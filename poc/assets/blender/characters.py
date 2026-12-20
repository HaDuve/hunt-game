"""Neon noir cast: the seven hackers and eight corp hunters from the concept sheets, plus companions.

Runs headless on Blender as a Python module, after textures.py (needs build/tex):

    python blender/characters.py --out build/raw [--only nova,agent] [--preview]

Every character shares:
  * the runner's 16-bone rig (same bone names), so the game can share and retarget clips;
  * five materials, identical across the cast: ch_cloth, ch_leather, ch_armor, ch_skin, ch_glow.
    Hue comes from vertex colour (COLOR_0) over neutral PBR detail maps, so one texture set covers
    the whole cast and the viewer dedupes them to one GPU copy (decision table in README);
  * clips idle / walk / run, with a per-character carry pose baked in (weapons, decks, laptops);
  * LOD0/1/2 (100 / 40 / 12 %), all skinned to the same rig, so a LOD swap costs no extra draws.

Outputs build/raw/characters/<id>.glb and build/raw/characters/<companion>.glb.
Blender is Z-up, the figure faces -Y; its right side is -X (".R" bones).
"""
import argparse
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import build as B  # noqa: E402  (bpy, helpers, materials, rig bones)
import bpy  # noqa: E402
import bmesh  # noqa: E402
from mathutils import Euler, Matrix, Vector  # noqa: E402

N = B.NEON
PARTS = []

# ---------------------------------------------------------------- materials (shared by the whole cast)

def build_materials(tex):
    B.TILE.update({"ch_cloth": 0.25, "ch_leather": 0.3, "ch_armor": 0.5, "ch_skin": 0.12})
    B.material("ch_cloth", tex, color="fabric", rough=0.85)
    B.material("ch_leather", tex, color="leather", rough=0.45)
    B.material("ch_armor", tex, color="armor", rough=0.35, metal=0.4)
    B.material("ch_skin", tex, color="skin", rough=0.5)
    B.material("ch_glow", tex, color="neon", emissive="neon", emis_strength=6.0, orm=False, normal=False, rough=0.2)
    for m in ("ch_cloth", "ch_leather", "ch_armor", "ch_skin", "ch_glow"):
        # vertex colour multiplies base colour (what three does with COLOR_0); wire it so Cycles agrees
        mat = B.MATS[m]
        nt = mat.node_tree
        p = nt.nodes["Principled BSDF"]
        ca = nt.nodes.new("ShaderNodeVertexColor"); ca.layer_name = "Col"
        link = next((l for l in nt.links if l.to_socket == p.inputs["Base Color"]), None)
        mix = nt.nodes.new("ShaderNodeMix"); mix.data_type = "RGBA"; mix.blend_type = "MULTIPLY"
        mix.inputs["Factor"].default_value = 1.0
        if link:
            nt.links.new(link.from_socket, mix.inputs["A"])
        else:
            mix.inputs["A"].default_value = (1, 1, 1, 1)
        nt.links.new(ca.outputs["Color"], mix.inputs["B"])
        nt.links.new(mix.outputs["Result"], p.inputs["Base Color"])


# ---------------------------------------------------------------- part helpers

def paint(ob, hexcol):
    me = ob.data
    a = me.color_attributes.get("Col") or me.color_attributes.new("Col", "BYTE_COLOR", "CORNER")
    c = B.hexcol(hexcol)
    srgb = tuple((x * 12.92 if x <= 0.0031308 else 1.055 * x ** (1 / 2.4) - 0.055) for x in c[:3]) + (1.0,)
    for d in a.data:
        d.color_srgb = srgb if hasattr(d, "color_srgb") else srgb
    me.color_attributes.active_color = a
    return ob


def rigid(ob, bone):
    g = ob.vertex_groups.new(name=bone)
    g.add(list(range(len(ob.data.vertices))), 1.0, "REPLACE")


def mk(name, bm, mat, col, bone=None, glow=None, smooth=False):
    ob = B.new_obj(name, bm, mat)
    if smooth:
        for p in ob.data.polygons:
            p.use_smooth = True
    if glow is not None:
        B.palette_uv(ob, N[glow])
        col = "ffffff"
    paint(ob, col or "ffffff")
    if bone:
        rigid(ob, bone)
    PARTS.append(ob)
    return ob


def _xf(bm, loc, rot):
    if rot:
        bmesh.ops.rotate(bm, cent=(0, 0, 0), matrix=Euler(rot).to_matrix(), verts=bm.verts)
    bmesh.ops.translate(bm, vec=Vector(loc), verts=bm.verts)


def ell(loc, r, mat, col, bone=None, seg=14, rings=9, rot=None, glow=None, cut=None):
    """Ellipsoid with radii r=(rx, ry, rz); cut=('z<', v) deletes faces below/above a local plane."""
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=rings, radius=1.0)
    bmesh.ops.scale(bm, vec=Vector(r), verts=bm.verts)
    if cut:
        ax, op, v = cut
        i = "xyz".index(ax)
        gone = [f for f in bm.faces if (f.calc_center_median()[i] < v) == (op == "<")]
        bmesh.ops.delete(bm, geom=gone, context="FACES")
    _xf(bm, loc, rot)
    return mk("ell", bm, mat, col, bone, glow, smooth=True)


def bx(loc, size, mat, col, bone=None, bevel=0.008, rot=None, glow=None, taper=None):
    """Bevelled box; taper=(sx, sy) scales the top face (plates that narrow upward)."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=Vector(size), verts=bm.verts)
    if taper:
        for v in bm.verts:
            if v.co.z > 0:
                v.co.x *= taper[0]; v.co.y *= taper[1]
    if bevel:
        bmesh.ops.bevel(bm, geom=bm.edges[:], offset=bevel, segments=1, affect="EDGES")
    _xf(bm, loc, rot)
    return mk("box", bm, mat, col, bone, glow)


def tube(a, b, r0, r1, mat, col, bone=None, seg=10, glow=None, caps=True, squash=1.0):
    """Tapered cylinder from a to b (radius r0 at a, r1 at b); squash flattens it front-to-back."""
    a, b = Vector(a), Vector(b)
    d = b - a
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=caps, segments=seg, radius1=r0, radius2=r1, depth=d.length)
    bmesh.ops.translate(bm, vec=Vector((0, 0, d.length / 2)), verts=bm.verts)
    if squash != 1.0:
        bmesh.ops.scale(bm, vec=Vector((1, squash, 1)), verts=bm.verts)
    q = Vector((0, 0, 1)).rotation_difference(d.normalized())
    bmesh.ops.rotate(bm, cent=(0, 0, 0), matrix=q.to_matrix(), verts=bm.verts)
    bmesh.ops.translate(bm, vec=a, verts=bm.verts)
    return mk("tube", bm, mat, col, bone, glow, smooth=True)


def ring(z0, z1, r0, r1, mat, col, bone=None, seg=20, gap=0.0, y=0.0, sides=None, thick=0.012, center=(0, 0), glow=None):
    """Open elliptical skirt/shell from z0 (radii r0=(rx,ry)) to z1 (r1), gap = front opening in radians."""
    bm = bmesh.new()
    rows = []
    a0 = -math.pi / 2 + gap / 2
    a1 = a0 + 2 * math.pi - gap
    n = seg if not gap else seg + 1
    for z, (rx, ry) in ((z0, r0), (z1, r1)):
        row = []
        for i in range(n):
            t = a0 + (a1 - a0) * i / (seg if not gap else seg)
            row.append(bm.verts.new((center[0] + rx * math.cos(t), center[1] + y + ry * math.sin(t), z)))
        rows.append(row)
    for i in range(n if not gap else n - 1):
        j = (i + 1) % n
        bm.faces.new((rows[0][i], rows[0][j], rows[1][j], rows[1][i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    ob = mk("ring", bm, mat, col, bone, glow, smooth=True)
    sol = ob.modifiers.new("sol", "SOLIDIFY"); sol.thickness = thick; sol.offset = 1.0
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.modifier_apply(modifier="sol")
    return ob


def mirror(fn, *args, **kw):
    """Call a part builder for the left side (x > 0) and the right side (x mirrored, bone .L -> .R)."""
    out = []
    for s in (1, -1):
        a = [((x[0] * s,) + tuple(x[1:])) if isinstance(x, tuple) and len(x) == 3 and isinstance(x[0], (int, float)) else x for x in args]
        k = dict(kw)
        if "bone" in k and k["bone"]:
            k["bone"] = k["bone"].replace(".L", ".L" if s == 1 else ".R")
        if "rot" in k and k["rot"]:
            r = k["rot"]; k["rot"] = (r[0], -r[1] if s == -1 else r[1], -r[2] if s == -1 else r[2])
        out.append(fn(*a, **k))
    return out


# ---------------------------------------------------------------- body

def body(cfg):
    """Skin-modifier body from a point graph with per-point radii; regions get material + colour."""
    k = cfg.get("bulk", 1.0)
    kl = cfg.get("legs", 1.0)
    P = {  # name: (pos, (rx, ry))
        "pelvis": ((0, 0, 0.95), (0.15 * k, 0.11 * k)), "belly": ((0, 0, 1.1), (0.14 * k, 0.1 * k)),
        "chest": ((0, -0.005, 1.3), (0.17 * k, 0.115 * k)), "neckb": ((0, 0, 1.45), (0.07, 0.07)),
        "neckt": ((0, 0.005, 1.57), (0.058, 0.06)), "jaw": ((0, -0.012, 1.64), (0.05, 0.05)),
        "skull": ((0, 0.0, 1.7), (0.05, 0.05)), "crown": ((0, 0.01, 1.74), (0.04, 0.04)),
    }
    for s, side in ((1, "L"), (-1, "R")):
        P.update({
            f"sh{side}": ((0.19 * s, 0, 1.43), (0.065 * k, 0.06 * k)), f"ua{side}": ((0.245 * s, 0.01, 1.3), (0.052 * k, 0.05 * k)),
            f"el{side}": ((0.29 * s, 0.02, 1.17), (0.042 * k, 0.04 * k)), f"fa{side}": ((0.32 * s, 0.0, 1.05), (0.042 * k, 0.038 * k)),
            f"wr{side}": ((0.35 * s, -0.02, 0.93), (0.03, 0.026)), f"hd{side}": ((0.365 * s, -0.03, 0.86), (0.038, 0.022)),
            f"fg{side}": ((0.372 * s, -0.035, 0.8), (0.03, 0.018)),
            f"hp{side}": ((0.1 * s, 0, 0.92), (0.088 * kl, 0.09 * kl)), f"th{side}": ((0.105 * s, 0.005, 0.72), (0.075 * kl, 0.078 * kl)),
            f"kn{side}": ((0.11 * s, 0.01, 0.5), (0.055 * kl, 0.058 * kl)), f"ca{side}": ((0.11 * s, 0.02, 0.32), (0.055 * kl, 0.06 * kl)),
            f"an{side}": ((0.11 * s, 0.03, 0.1), (0.038, 0.04)), f"to{side}": ((0.11 * s, -0.12, 0.035), (0.042, 0.03)),
        })
    E = [("pelvis", "belly"), ("belly", "chest"), ("chest", "neckb"), ("neckb", "neckt"), ("neckt", "jaw"), ("jaw", "skull"),
         ("skull", "crown")]
    for side in "LR":
        E += [("neckb", f"sh{side}"), (f"sh{side}", f"ua{side}"), (f"ua{side}", f"el{side}"), (f"el{side}", f"fa{side}"),
              (f"fa{side}", f"wr{side}"), (f"wr{side}", f"hd{side}"), (f"hd{side}", f"fg{side}"),
              ("pelvis", f"hp{side}"), (f"hp{side}", f"th{side}"), (f"th{side}", f"kn{side}"), (f"kn{side}", f"ca{side}"),
              (f"ca{side}", f"an{side}"), (f"an{side}", f"to{side}")]
    bm = bmesh.new()
    V = {n: bm.verts.new(p) for n, (p, _) in P.items()}
    for a, b in E:
        bm.edges.new((V[a], V[b]))
    me = bpy.data.meshes.new("body")
    bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new("body", me)
    bpy.context.scene.collection.objects.link(ob)
    ob.modifiers.new("skin", "SKIN")
    sub = ob.modifiers.new("sub", "SUBSURF"); sub.levels = cfg.get("subsurf", 2)
    names = list(P)
    sv = me.skin_vertices[0].data
    for i, n in enumerate(names):
        sv[i].radius = P[n][1]
    sv[names.index("pelvis")].use_root = True
    for o in bpy.context.selected_objects:
        o.select_set(False)
    bpy.context.view_layer.objects.active = ob; ob.select_set(True)
    for m in list(ob.modifiers):
        bpy.ops.object.modifier_apply(modifier=m.name)
    me = ob.data
    if not me.uv_layers:
        me.uv_layers.new(name="UVMap")
    for p in me.polygons:
        p.use_smooth = True
    mats = ["ch_cloth", "ch_leather", "ch_skin", "ch_armor"]
    for m in mats:
        me.materials.append(B.MATS[m])
    a = me.color_attributes.new("Col", "BYTE_COLOR", "CORNER")
    me.color_attributes.active_color = a
    reg = cfg["regions"]  # region -> (material, colour)
    def region(c):
        if c.z > 1.6:
            return "head"
        if c.z > 1.5:
            return "neck"
        if abs(c.x) > 0.33 and c.z < 0.95:
            return "hands"
        if c.z < 0.2:
            return "feet"
        if c.z < 0.88 or (c.z < 0.98 and abs(c.x) > 0.06 and abs(c.x) < 0.2):
            return "legs"
        if abs(c.x) > 0.24 and c.z < 1.12:
            return "forearms"
        if abs(c.x) > 0.2:
            return "arms"
        return "torso"
    for p in me.polygons:
        r = region(p.center)
        mat, col = reg.get(r) or reg.get({"neck": "head", "forearms": "arms"}.get(r, r)) or reg["torso"]
        p.material_index = mats.index(mat)
        c = B.hexcol(col)
        srgb = tuple((x * 12.92 if x <= 0.0031308 else 1.055 * x ** (1 / 2.4) - 0.055) for x in c[:3]) + (1.0,)
        for li in p.loop_indices:
            a.data[li].color_srgb = srgb
    PARTS.append(ob)
    # the head is a sculpted pair of ellipsoids (cranium + jaw), rigid on the head bone
    hm, hc = reg["head"]
    ell((0, 0.004, 1.735), (0.093, 0.106, 0.112), hm, hc, "head", seg=18, rings=12)
    ell((0, -0.03, 1.655), (0.074, 0.075, 0.062), hm, hc, "head", seg=14, rings=8)
    ell((0, -0.01, 1.6), (0.058, 0.06, 0.06), hm, hc, "neck", seg=10, rings=6)
    return ob


def face(skin, eyes="ffffff", eye_glow=None, nose=True, ears=True, brow=None):
    if nose:
        ell((0, -0.094, 1.7), (0.012, 0.014, 0.022), "ch_skin", skin, "head", seg=8, rings=6, rot=(0.25, 0, 0))
    if ears:
        mirror(ell, (0.093, 0.0, 1.72), (0.012, 0.025, 0.032), "ch_skin", skin, bone="head", seg=8, rings=6)
    for s in (1, -1):
        if eye_glow:
            ell((0.035 * s, -0.088, 1.735), (0.014, 0.008, 0.008), "ch_glow", None, "head", seg=8, rings=5, glow=eye_glow)
        else:
            ell((0.035 * s, -0.087, 1.735), (0.013, 0.008, 0.008), "ch_skin", eyes, "head", seg=8, rings=5)
    if brow:
        bx((0, -0.094, 1.756), (0.09, 0.012, 0.01), "ch_cloth", brow, "head", bevel=0.003)


# ---------------------------------------------------------------- gear library

def boots(col, h=0.2, sole="111111", glow=None, chunky=1.0):
    for s, side in ((1, "L"), (-1, "R")):
        tube((0.11 * s, 0.03, 0.0), (0.11 * s, 0.03, h), 0.055 * chunky, 0.05 * chunky, "ch_leather", col, f"shin.{side}", seg=10)
        ell((0.11 * s, -0.08, 0.045), (0.05 * chunky, 0.1 * chunky, 0.045), "ch_leather", col, f"foot.{side}", seg=10, rings=6)
        bx((0.11 * s, -0.04, 0.012), (0.1 * chunky, 0.27 * chunky, 0.024), "ch_leather", sole, f"foot.{side}", bevel=0.006)
        if glow:
            bx((0.11 * s, -0.04, 0.026), (0.104 * chunky, 0.2 * chunky, 0.006), "ch_glow", None, f"foot.{side}", bevel=0, glow=glow)


def gloves(col, cuff=True):
    for s, side in ((1, "L"), (-1, "R")):
        ell((0.365 * s, -0.03, 0.855), (0.042, 0.027, 0.06), "ch_leather", col, f"hand.{side}", seg=10, rings=6)
        if cuff:
            tube((0.345 * s, -0.018, 0.9), (0.352 * s, -0.022, 0.96), 0.036, 0.038, "ch_leather", col, f"forearm.{side}", seg=10)


def belt(col, z=0.97, buckle="9a9a9a", pouches=0, pouch_col=None, k=1.0):
    ring(z - 0.025, z + 0.025, (0.158 * k, 0.118 * k), (0.158 * k, 0.118 * k), "ch_leather", col, None, seg=20, thick=0.01)
    bx((0, -0.125 * k, z), (0.05, 0.015, 0.04), "ch_armor", buckle, "hips", bevel=0.004)
    for i in range(pouches):
        a = math.radians(-50 + 100 * i / max(1, pouches - 1)) + math.pi / 2
        x, y = 0.165 * k * math.cos(a + math.pi / 2), 0.125 * k * math.sin(a + math.pi / 2)
        bx((x, -abs(y) if i % 2 else abs(y) * 0.6, z - 0.03), (0.06, 0.04, 0.07), "ch_leather", pouch_col or col, "hips", bevel=0.008)


def headphones(col, glow=None):
    tube((0.1, 0.0, 1.72), (-0.1, 0.0, 1.72), 0.012, 0.012, "ch_armor", col, "head", seg=6)
    ring(1.72, 1.735, (0.115, 0.11), (0.115, 0.11), "ch_armor", col, "head", seg=16, thick=0.012)
    for s in (1, -1):
        tube((0.095 * s, 0.0, 1.72), (0.125 * s, 0.0, 1.72), 0.04, 0.038, "ch_armor", col, "head", seg=12)
        if glow:
            tube((0.125 * s, 0.0, 1.72), (0.128 * s, 0.0, 1.72), 0.025, 0.025, "ch_glow", None, "head", seg=10, glow=glow)


def helmet(col, k=1.0, visor=None, visor_kind="band", eyes=None, crest=False, chin=True):
    ell((0, 0.008, 1.74), (0.118 * k, 0.13 * k, 0.125 * k), "ch_armor", col, "head", seg=18, rings=10)
    if chin:
        ell((0, -0.03, 1.655), (0.1 * k, 0.1 * k, 0.06 * k), "ch_armor", col, "head", seg=14, rings=7)
    if visor_kind == "band" and visor:
        ell((0, -0.03, 1.735), (0.108 * k, 0.11 * k, 0.026 * k), "ch_glow", None, "head", seg=18, rings=6,
            glow=visor, cut=("y", ">", 0.0))
    elif visor_kind == "plate" and visor:
        bx((0, -0.118 * k, 1.735), (0.14 * k, 0.03, 0.06 * k), "ch_armor", "0a0a0c", "head", bevel=0.01)
        bx((0, -0.134 * k, 1.735), (0.12 * k, 0.004, 0.026 * k), "ch_glow", None, "head", bevel=0, glow=visor)
    elif visor_kind == "slit" and visor:
        bx((0, -0.125 * k, 1.735), (0.1 * k, 0.012, 0.012), "ch_glow", None, "head", bevel=0, glow=visor,
           rot=(0, 0, 0))
        tube((0, -0.12 * k, 1.73), (0, -0.12 * k, 1.62), 0.006, 0.004, "ch_glow", None, "head", seg=6, glow=visor)
    if eyes:
        for s in (1, -1):
            tube((0.04 * s, -0.11 * k, 1.735), (0.04 * s, -0.135 * k, 1.735), 0.024, 0.024, "ch_armor", "101010", "head", seg=10)
            tube((0.04 * s, -0.135 * k, 1.735), (0.04 * s, -0.138 * k, 1.735), 0.018, 0.018, "ch_glow", None, "head", seg=10, glow=eyes)
    if crest:
        bx((0, 0.0, 1.86 * k ** 0.2), (0.025, 0.2 * k, 0.03), "ch_armor", col, "head", bevel=0.008)


def gasmask(col, filt="1a1a1a", lens=None, bone="head", z=1.66):
    ell((0, -0.075, z), (0.07, 0.05, 0.05), "ch_armor", col, bone, seg=12, rings=7)
    for s in (1, -1):
        tube((0.045 * s, -0.1, z - 0.02), (0.07 * s, -0.14, z - 0.035), 0.026, 0.026, "ch_armor", filt, bone, seg=10)
        if lens:
            tube((0.07 * s, -0.142, z - 0.036), (0.072 * s, -0.146, z - 0.037), 0.016, 0.016, "ch_glow", None, bone, seg=10, glow=lens)


def pauldrons(col, k=1.0, trim=None, z=1.45):
    for s, side in ((1, "L"), (-1, "R")):
        ell((0.2 * s * k, 0.0, z), (0.1 * k, 0.1 * k, 0.07 * k), "ch_armor", col, f"arm.{side}", seg=12, rings=8,
            cut=("z", "<", -0.02))
        if trim:
            bx((0.27 * s * k, -0.01, z - 0.02), (0.012, 0.09 * k, 0.012), "ch_glow", None, f"arm.{side}", bevel=0, glow=trim)


def chest_plate(col, k=1.0, z=(1.1, 1.44), glow=None, glow_z=1.3, emblem=None):
    ring(z[0], z[1], (0.17 * k, 0.13 * k), (0.2 * k, 0.14 * k), "ch_armor", col, None, seg=22, thick=0.025)
    bx((0, -0.14 * k, (z[0] + z[1]) / 2 + 0.03), (0.26 * k, 0.04, (z[1] - z[0]) * 0.7), "ch_armor", col, "spine",
       bevel=0.02, taper=(1.15, 1.0))
    if glow:
        bx((0, -0.165 * k, glow_z), (0.08 * k, 0.006, 0.014), "ch_glow", None, "spine", bevel=0, glow=glow)
    if emblem:
        bx((0, -0.164 * k, glow_z + 0.06), (0.05, 0.006, 0.05), "ch_armor", emblem, "spine", bevel=0.004, rot=(0, math.radians(45), 0))


def limb_armor(col, which=("shin", "thigh", "forearm", "arm"), k=1.0, kl=1.0, glow=None):
    for s, side in ((1, "L"), (-1, "R")):
        if "shin" in which:
            tube((0.11 * s, 0.01, 0.22), (0.11 * s, 0.0, 0.46), 0.063 * kl, 0.068 * kl, "ch_armor", col, f"shin.{side}", seg=10, squash=0.9)
            ell((0.11 * s, -0.04, 0.5), (0.055 * kl, 0.04 * kl, 0.06 * kl), "ch_armor", col, f"shin.{side}", seg=10, rings=6)
        if "thigh" in which:
            tube((0.105 * s, 0.0, 0.6), (0.102 * s, 0.0, 0.84), 0.085 * kl, 0.095 * kl, "ch_armor", col, f"thigh.{side}", seg=12,
                 squash=0.95)
        if "forearm" in which:
            tube((0.295 * s, 0.015, 1.14), (0.345 * s, -0.015, 0.95), 0.05 * k, 0.042 * k, "ch_armor", col, f"forearm.{side}", seg=10)
            if glow:
                tube((0.32 * s, -0.04, 1.08), (0.335 * s, -0.045, 1.0), 0.008, 0.008, "ch_glow", None, f"forearm.{side}", seg=6, glow=glow)
        if "arm" in which:
            tube((0.215 * s, 0.005, 1.38), (0.28 * s, 0.015, 1.2), 0.062 * k, 0.052 * k, "ch_armor", col, f"arm.{side}", seg=10)


def coat(col, lining=None, z_top=1.42, z_bot=0.42, flare=1.25, gap=0.5, collar=None, trim=None, k=1.0):
    """Long coat: torso shell + skirt (weights follow the nearest bones), sleeves, high collar."""
    ring(1.0, z_top, (0.175 * k, 0.13 * k), (0.2 * k, 0.135 * k), "ch_leather", col, None, seg=22, gap=0.25, thick=0.014)
    ring(z_bot, 1.0, (0.2 * k * flare, 0.17 * k * flare), (0.175 * k, 0.13 * k), "ch_leather", col, None, seg=22, gap=gap,
         thick=0.014)
    if lining:
        ring(z_bot + 0.005, 0.99, (0.193 * k * flare, 0.163 * k * flare), (0.168 * k, 0.124 * k), "ch_cloth", lining, None, seg=22,
             gap=gap, thick=0.004)
    for s, side in ((1, "L"), (-1, "R")):
        tube((0.205 * s, 0.0, 1.43), (0.29 * s, 0.02, 1.17), 0.072 * k, 0.06 * k, "ch_leather", col, f"arm.{side}", seg=10)
        tube((0.29 * s, 0.02, 1.17), (0.345 * s, -0.015, 0.94), 0.06 * k, 0.052 * k, "ch_leather", col, f"forearm.{side}", seg=10)
    if collar:
        ring(1.44, 1.62, (0.11, 0.1), (0.13, 0.12), "ch_leather", collar, "spine", seg=16, gap=0.9, thick=0.012)
    if trim:
        for s in (1, -1):
            a = -math.pi / 2 + 0.25 * s
            x0, y0 = 0.2 * k * math.cos(a) * flare, 0.17 * k * math.sin(a) * flare
            tube((x0 * 0.92 + 0.0, y0 * 0.95, z_bot + 0.02), (0.06 * s, -0.135 * k, 1.4), 0.006, 0.006, "ch_glow", None, None, seg=5,
                 glow=trim)
        ring(z_bot, z_bot + 0.008, (0.202 * k * flare, 0.172 * k * flare), (0.202 * k * flare, 0.172 * k * flare), "ch_glow",
             None, None, seg=22, gap=gap, thick=0.004, glow=trim)


def jacket(col, accent=None, k=1.0, z_bot=0.92, collar=True, puffy=1.0):
    ring(z_bot, 1.44, (0.17 * k * puffy, 0.125 * k * puffy), (0.2 * k * puffy, 0.135 * k * puffy), "ch_cloth", col, None, seg=22,
         thick=0.03)
    for s, side in ((1, "L"), (-1, "R")):
        tube((0.205 * s, 0.0, 1.43), (0.29 * s, 0.02, 1.17), 0.075 * k * puffy, 0.064 * k * puffy, "ch_cloth", col, f"arm.{side}", seg=10)
        tube((0.29 * s, 0.02, 1.17), (0.345 * s, -0.015, 0.95), 0.064 * k * puffy, 0.05 * k, "ch_cloth", col, f"forearm.{side}", seg=10)
        if accent:
            tube((0.33 * s, -0.005, 1.0), (0.345 * s, -0.015, 0.95), 0.053 * k, 0.051 * k, "ch_cloth", accent, f"forearm.{side}", seg=10)
    if collar:
        ring(1.42, 1.52, (0.105, 0.1), (0.1, 0.095), "ch_cloth", col, "spine", seg=16, gap=0.6, thick=0.02)
    if accent:
        for s in (1, -1):
            bx((0.1 * s, -0.15 * k, 1.28), (0.03, 0.01, 0.2), "ch_cloth", accent, "spine", bevel=0.003, rot=(0, 0.5 * s, 0))


def backpack(col, w=0.32, h=0.42, d=0.16, z=1.2, strap="222222"):
    bx((0, 0.16 + d / 2, z), (w, d, h), "ch_leather", col, "spine", bevel=0.03)
    for s in (1, -1):
        tube((0.09 * s, -0.12, 1.42), (0.11 * s, -0.13, 1.05), 0.012, 0.012, "ch_leather", strap, "spine", seg=6, squash=0.4)


def drone_body(loc, col, eye, scale=1.0, bone=None):
    """A small quad drone hovering by a shoulder (rigid to a bone) or alone."""
    x, y, z = loc
    s = scale
    ell((x, y, z), (0.07 * s, 0.09 * s, 0.035 * s), "ch_armor", col, bone, seg=12, rings=6)
    tube((x, y - 0.08 * s, z), (x, y - 0.1 * s, z), 0.016 * s, 0.016 * s, "ch_glow", None, bone, seg=8, glow=eye)
    for ax in (1, -1):
        for ay in (1, -1):
            tube((x, y, z), (x + 0.12 * s * ax, y + 0.1 * s * ay, z + 0.01 * s), 0.008 * s, 0.006 * s, "ch_armor", col, bone, seg=6)
            tube((x + 0.12 * s * ax, y + 0.1 * s * ay, z + 0.015 * s), (x + 0.12 * s * ax, y + 0.1 * s * ay, z + 0.02 * s),
                 0.045 * s, 0.045 * s, "ch_armor", "202024", bone, seg=12)


# weapons / tools, built in the rest frame next to the bone they ride on

def rifle(col="16171a", accent=None, glow=None, loc=(0.0, -0.2, 1.15), rot=(0, 0.55, 0), bone="spine", scope=False, length=0.75):
    """Assault rifle along local X (muzzle to -X = the figure's right), carried across the chest."""
    parts = []
    def P(ob):
        parts.append(ob); return ob
    P(bx((0, 0, 0), (0.42 * length / 0.75, 0.05, 0.085), "ch_armor", col, bone, bevel=0.008))
    P(tube((-0.2 * length / 0.75, 0, 0.015), (-0.42 * length / 0.75, 0, 0.015), 0.013, 0.012, "ch_armor", "0c0c0e", bone, seg=8))
    P(bx((0.25 * length / 0.75, 0, -0.01), (0.16, 0.04, 0.07), "ch_armor", accent or col, bone, bevel=0.01))
    P(bx((0.05, 0, -0.08), (0.035, 0.03, 0.09), "ch_armor", "0c0c0e", bone, bevel=0.005, rot=(0, -0.3, 0)))
    P(bx((-0.06, 0, -0.07), (0.04, 0.035, 0.11), "ch_armor", col, bone, bevel=0.005, rot=(0, 0.2, 0)))
    if scope:
        P(tube((0.08, 0, 0.07), (-0.12, 0, 0.07), 0.022, 0.025, "ch_armor", "0c0c0e", bone, seg=10))
        if glow:
            P(tube((-0.12, 0, 0.07), (-0.125, 0, 0.07), 0.018, 0.018, "ch_glow", None, bone, seg=10, glow=glow))
    elif glow:
        P(bx((0.0, -0.028, 0.02), (0.18, 0.004, 0.012), "ch_glow", None, bone, bevel=0, glow=glow))
    _place(parts, loc, rot)


def _place(parts, loc, rot):
    m = Matrix.Translation(Vector(loc)) @ Euler(rot).to_matrix().to_4x4()
    for ob in parts:
        ob.data.transform(m)


def sniper(col="141518", glow=None, loc=(0.0, -0.24, 1.12), rot=(0, -0.3, 0.5), bone="spine"):
    parts = [bx((0, 0, 0), (0.5, 0.045, 0.08), "ch_armor", col, bone, bevel=0.008),
             tube((-0.25, 0, 0.012), (-0.72, 0, 0.012), 0.012, 0.011, "ch_armor", "0c0c0e", bone, seg=8),
             bx((-0.74, 0, 0.012), (0.06, 0.035, 0.035), "ch_armor", "0c0c0e", bone, bevel=0.006),
             bx((0.32, 0, -0.02), (0.2, 0.04, 0.09), "ch_armor", col, bone, bevel=0.01),
             tube((0.12, 0, 0.075), (-0.16, 0, 0.075), 0.024, 0.028, "ch_armor", "0c0c0e", bone, seg=10),
             bx((0.05, 0, -0.08), (0.035, 0.03, 0.09), "ch_armor", "0c0c0e", bone, bevel=0.005, rot=(0, -0.3, 0)),
             tube((-0.3, 0, -0.03), (-0.34, -0.03, -0.18), 0.006, 0.006, "ch_armor", "0c0c0e", bone, seg=5),
             tube((-0.3, 0, -0.03), (-0.34, 0.03, -0.18), 0.006, 0.006, "ch_armor", "0c0c0e", bone, seg=5)]
    if glow:
        parts.append(tube((-0.16, 0, 0.075), (-0.165, 0, 0.075), 0.02, 0.02, "ch_glow", None, bone, seg=10, glow=glow))
    _place(parts, loc, rot)


def smg(col="111214", glow=None, bone="hand.R", loc=(-0.37, -0.12, 0.8), rot=(0, 0, math.pi / 2)):
    """Compact SMG hanging from the right hand, muzzle forward (local -X rotated to -Y)."""
    parts = [bx((0, 0, 0), (0.24, 0.04, 0.07), "ch_armor", col, bone, bevel=0.006),
             tube((-0.12, 0, 0.012), (-0.28, 0, 0.012), 0.018, 0.018, "ch_armor", "0c0c0e", bone, seg=8),
             bx((0.05, 0, -0.06), (0.03, 0.03, 0.08), "ch_armor", "0c0c0e", bone, bevel=0.004, rot=(0, -0.2, 0)),
             bx((-0.04, 0, -0.07), (0.03, 0.028, 0.1), "ch_armor", col, bone, bevel=0.004)]
    if glow:
        parts.append(bx((0, -0.022, 0.02), (0.1, 0.004, 0.008), "ch_glow", None, bone, bevel=0, glow=glow))
    _place(parts, loc, rot)


def launcher(col="151517", accent="7a1a22", glow="orange", loc=(0.0, -0.22, 1.1), rot=(0, 0.35, 0)):
    parts = [tube((0.15, 0, 0), (-0.38, 0, 0), 0.055, 0.055, "ch_armor", col, "spine", seg=12),
             tube((-0.38, 0, 0), (-0.44, 0, 0), 0.065, 0.065, "ch_armor", col, "spine", seg=12),
             tube((0.0, 0, 0.0), (0.0, 0, 0), 0.07, 0.07, "ch_armor", col, "spine", seg=12),
             bx((0.08, 0, 0), (0.2, 0.13, 0.13), "ch_armor", accent, "spine", bevel=0.02),
             bx((0.25, 0, -0.02), (0.14, 0.05, 0.09), "ch_armor", col, "spine", bevel=0.01),
             bx((0.04, 0, -0.1), (0.035, 0.03, 0.09), "ch_armor", "0c0c0e", "spine", bevel=0.004),
             tube((-0.445, 0, 0), (-0.45, 0, 0), 0.045, 0.045, "ch_glow", None, "spine", seg=12, glow=glow),
             bx((0.08, -0.068, 0.0), (0.12, 0.004, 0.02), "ch_glow", None, "spine", bevel=0, glow=glow)]
    _place(parts, loc, rot)


def shield(col="1a1b1e", glow="amber", emblem=True):
    """Riot shield strapped to the left forearm."""
    parts = [bx((0, 0, 0), (0.04, 0.5, 0.95), "ch_armor", col, "forearm.L", bevel=0.03),
             bx((-0.025, -0.02, 0.28), (0.012, 0.3, 0.12), "ch_glow", None, "forearm.L", bevel=0, glow=glow)]
    if emblem:
        parts.append(bx((0.025, 0.0, -0.05), (0.01, 0.14, 0.14), "ch_glow", None, "forearm.L", bevel=0, glow=glow,
                        rot=(math.radians(45), 0, 0)))
    _place(parts, (0.47, -0.12, 0.98), (0, 0, -0.25))


def arm_cannon(col="1a1b1e", glow="amber"):
    tube((-0.29, 0.02, 1.15), (-0.37, -0.03, 0.82), 0.085, 0.075, "ch_armor", col, "forearm.R", seg=12)
    tube((-0.37, -0.03, 0.82), (-0.385, -0.04, 0.68), 0.06, 0.055, "ch_armor", "111111", "forearm.R", seg=12)
    tube((-0.385, -0.04, 0.68), (-0.387, -0.04, 0.672), 0.04, 0.04, "ch_glow", None, "forearm.R", seg=12, glow=glow)


def katana(side, glow="red", hilt="c9a227"):
    s, b = (1, "hand.L") if side == "L" else (-1, "hand.R")
    x, y, z = 0.372 * s, -0.06, 0.84
    tube((x, y + 0.08, z + 0.02), (x, y - 0.06, z - 0.01), 0.014, 0.014, "ch_leather", "151515", b, seg=8)
    tube((x, y - 0.06, z - 0.01), (x, y - 0.075, z - 0.013), 0.04, 0.04, "ch_armor", hilt, b, seg=10)
    bx((x, y - 0.42, z - 0.07), (0.006, 0.68, 0.03), "ch_glow", None, b, bevel=0.002, glow=glow, rot=(-0.17, 0, 0))


def keyboard_deck(col="8a8d92", glow="green"):
    """Portable deck held in front of the belly (carry pose bends both forearms)."""
    bx((0, -0.33, 1.1), (0.46, 0.2, 0.05), "ch_armor", col, "spine", bevel=0.012, rot=(0.25, 0, 0))
    bx((0, -0.33, 1.13), (0.38, 0.13, 0.012), "ch_armor", "1a1c20", "spine", bevel=0.003, rot=(0.25, 0, 0))
    bx((0.16, -0.39, 1.12), (0.06, 0.03, 0.01), "ch_glow", None, "spine", bevel=0, glow=glow, rot=(0.25, 0, 0))
    tube((0.2, -0.25, 1.08), (0.18, 0.12, 0.88), 0.008, 0.008, "ch_leather", "c83a2a", "spine", seg=5)


def laptop(glow="cyan"):
    """Open laptop balanced on the left forearm."""
    bx((0.24, -0.3, 1.12), (0.3, 0.22, 0.016), "ch_armor", "8f949c", "spine", bevel=0.004, rot=(0, 0, 0.3))
    bx((0.2, -0.4, 1.23), (0.3, 0.012, 0.2), "ch_armor", "8f949c", "spine", bevel=0.004, rot=(-0.3, 0, 0.3))
    bx((0.2, -0.392, 1.23), (0.06, 0.004, 0.06), "ch_glow", None, "spine", bevel=0, glow=glow, rot=(-0.3, 0, 0.3))


def tablet(side, glow, col="2a2c30", screen=True, holo=False):
    s, b = (1, "spine") if side == "L" else (-1, "spine")
    loc = (0.22 * s, -0.3, 1.13)
    bx(loc, (0.2, 0.28, 0.018), "ch_armor", col, b, bevel=0.006, rot=(0.2, 0, 0))
    if screen:
        bx((loc[0], loc[1], loc[2] + 0.012), (0.17, 0.24, 0.004), "ch_glow", None, b, bevel=0, glow=glow, rot=(0.2, 0, 0))
    if holo:  # a few floating holo panels / nodes above the slate
        for i, (dx, dz) in enumerate(((0.0, 0.14), (0.06, 0.22), (-0.07, 0.24))):
            bx((loc[0] + dx, loc[1] - 0.02, loc[2] + dz), (0.11, 0.004, 0.07), "ch_glow", None, b, bevel=0, glow=glow,
               rot=(0.1, 0, 0.2 * i))


def jetpack(col, glow):
    for s in (1, -1):
        tube((0.07 * s, 0.17, 1.38), (0.07 * s, 0.17, 1.05), 0.045, 0.05, "ch_armor", col, "spine", seg=10)
        tube((0.07 * s, 0.17, 1.05), (0.07 * s, 0.17, 1.02), 0.035, 0.035, "ch_glow", None, "spine", seg=10, glow=glow)
    bx((0, 0.15, 1.25), (0.16, 0.08, 0.28), "ch_armor", col, "spine", bevel=0.02)


def tanks(col, hose_glow="orange"):
    for s in (1, -1):
        tube((0.085 * s, 0.2, 1.05), (0.085 * s, 0.2, 1.42), 0.07, 0.07, "ch_armor", col, "spine", seg=12)
        ell((0.085 * s, 0.2, 1.42), (0.07, 0.07, 0.04), "ch_armor", col, "spine", seg=12, rings=6)
    tube((0.12, 0.17, 1.45), (0.18, -0.02, 1.62), 0.012, 0.012, "ch_glow", None, "spine", seg=6, glow=hose_glow)


def antenna_pack(col):
    backpack(col, w=0.36, h=0.5, d=0.2, z=1.22, strap="3a2a1c")
    tube((0.12, 0.3, 1.45), (0.14, 0.32, 1.95), 0.008, 0.004, "ch_armor", "333333", "spine", seg=5)
    tube((-0.1, 0.28, 1.45), (-0.16, 0.3, 1.7), 0.01, 0.01, "ch_armor", "444444", "spine", seg=5)
    ell((-0.17, 0.3, 1.75), (0.08, 0.025, 0.08), "ch_armor", "9a9da2", "spine", seg=12, rings=6, rot=(0.4, 0, 0.3),
        cut=("y", ">", 0.0))
    bx((0.0, 0.37, 1.18), (0.22, 0.02, 0.18), "ch_armor", "2a2c2f", "spine", bevel=0.006)
    for i in range(3):
        bx((-0.06 + i * 0.06, 0.382, 1.22), (0.03, 0.004, 0.02), "ch_glow", None, "spine", bevel=0,
           glow=("green", "amber", "red")[i])
    tube((0.16, 0.25, 1.05), (0.26, -0.1, 0.95), 0.008, 0.008, "ch_leather", "c83a2a", "spine", seg=5)


def poncho(col, trim=None, hood=False, k=1.0, z_bot=0.86):
    """Wide cape over the shoulders: a cone from the neck flaring to mid-thigh."""
    ring(z_bot, 1.47, (0.36 * k, 0.26 * k), (0.12, 0.1), "ch_cloth", col, None, seg=24, thick=0.012)
    if trim:
        ring(z_bot, z_bot + 0.012, (0.362 * k, 0.262 * k), (0.36 * k, 0.26 * k), "ch_glow", None, None, seg=24, thick=0.004, glow=trim)
    if hood:
        ell((0, 0.04, 1.52), (0.15, 0.13, 0.08), "ch_cloth", col, "spine", seg=14, rings=7)


def hair(style, col, bead=None):
    if style == "spiky":
        ell((0, 0.01, 1.76), (0.1, 0.112, 0.09), "ch_cloth", col, "head", seg=14, rings=8, cut=("z", "<", -0.01))
        for i, (x, y, z, dx, dy, dz) in enumerate([(0, -0.06, 1.82, 0, -0.07, 0.08), (0.05, -0.03, 1.83, 0.05, -0.04, 0.09),
                                                    (-0.05, -0.03, 1.83, -0.05, -0.04, 0.09), (0, 0.03, 1.85, 0, 0.05, 0.08),
                                                    (0.06, 0.04, 1.8, 0.07, 0.06, 0.05), (-0.06, 0.04, 1.8, -0.07, 0.06, 0.05),
                                                    (0.0, -0.09, 1.79, 0.02, -0.08, 0.02), (0.08, -0.02, 1.78, 0.07, -0.02, 0.03)]):
            tube((x, y, z), (x + dx, y + dy, z + dz), 0.035, 0.002, "ch_cloth", col, "head", seg=6)
    elif style == "dreads":
        ell((0, 0.012, 1.76), (0.098, 0.11, 0.088), "ch_cloth", col, "head", seg=14, rings=8, cut=("z", "<", -0.02))
        for i in range(16):
            a = math.radians(-40 + 260 * i / 15) + math.pi / 2
            x, y = 0.085 * math.cos(a), 0.095 * math.sin(a) + 0.015
            if y < -0.05:
                continue
            top = (x, y, 1.79)
            end = (x * 1.25, y * 1.1 + 0.03, 1.79 - 0.13 - 0.05 * (i % 3))
            tube(top, end, 0.012, 0.01, "ch_cloth", col, "head", seg=6)
            if bead and i % 3 == 0:
                tube(end, (end[0], end[1], end[2] - 0.015), 0.013, 0.013, "ch_glow", None, "head", seg=6, glow=bead)
        bx((0.0, 0.0, 1.86), (0.12, 0.13, 0.03), "ch_cloth", col, "head", bevel=0.01)
    elif style == "buzz":
        ell((0, 0.008, 1.755), (0.097, 0.108, 0.092), "ch_cloth", col, "head", seg=14, rings=8, cut=("z", "<", 0.0))
    elif style == "slick":
        ell((0, 0.015, 1.765), (0.099, 0.112, 0.09), "ch_cloth", col, "head", seg=14, rings=8, cut=("z", "<", -0.005))
        ell((0, -0.04, 1.835), (0.075, 0.07, 0.04), "ch_cloth", col, "head", seg=12, rings=6, rot=(0.4, 0, 0))
    elif style == "undercut":  # shaved sides, long top swept to one side
        ell((0, 0.008, 1.755), (0.097, 0.108, 0.09), "ch_cloth", "2a1a2a", "head", seg=14, rings=8, cut=("z", "<", 0.0))
        ell((0.02, -0.01, 1.82), (0.085, 0.11, 0.05), "ch_cloth", col, "head", seg=14, rings=7, rot=(0, -0.25, 0))
        tube((0.06, -0.08, 1.82), (-0.06, -0.12, 1.72), 0.03, 0.006, "ch_cloth", col, "head", seg=8, squash=0.5)
    elif style == "beanie":
        ell((0, 0.008, 1.765), (0.105, 0.115, 0.105), "ch_cloth", col, "head", seg=14, rings=8, cut=("z", "<", -0.02))
        ring(1.74, 1.78, (0.108, 0.118), (0.108, 0.118), "ch_cloth", col, "head", seg=16, thick=0.014)
        ell((-0.03, 0.03, 1.86), (0.05, 0.05, 0.05), "ch_cloth", col, "head", seg=8, rings=5)


def visor_band(glow, col="161820", z=1.735):
    ell((0, -0.02, z), (0.104, 0.1, 0.028), "ch_armor", col, "head", seg=16, rings=6, cut=("y", ">", 0.02))
    bx((0, -0.105, z), (0.15, 0.006, 0.02), "ch_glow", None, "head", bevel=0, glow=glow)


def goggles(col, lens=None, lens_col="20262c", z=1.74, quad=False):
    ring(z - 0.02, z + 0.02, (0.103, 0.112), (0.103, 0.112), "ch_leather", "1a1a1a", "head", seg=16, thick=0.006)
    pts = ((0.04, 0.0), (-0.04, 0.0)) if not quad else ((0.03, 0.014), (-0.03, 0.014), (0.065, -0.012), (-0.065, -0.012))
    for x, dz in pts:
        r = 0.032 if not quad else 0.02
        tube((x, -0.085, z + dz), (x * 1.05, -0.125, z + dz), r, r * 0.9, "ch_armor", col, "head", seg=10)
        if lens:
            tube((x * 1.05, -0.125, z + dz), (x * 1.05, -0.128, z + dz), r * 0.75, r * 0.75, "ch_glow", None, "head", seg=10, glow=lens)
        else:
            tube((x * 1.05, -0.125, z + dz), (x * 1.05, -0.128, z + dz), r * 0.8, r * 0.8, "ch_armor", lens_col, "head", seg=10)


def cyber_arm(side, col="b8bcc4", joint="2a2c30", glow="cyan"):
    s, sd = (1, "L") if side == "L" else (-1, "R")
    tube((0.2 * s, 0.0, 1.43), (0.29 * s, 0.02, 1.17), 0.05, 0.042, "ch_armor", col, f"arm.{sd}", seg=10)
    ell((0.29 * s, 0.02, 1.17), (0.042, 0.042, 0.042), "ch_armor", joint, f"forearm.{sd}", seg=10, rings=6)
    tube((0.29 * s, 0.02, 1.17), (0.35 * s, -0.02, 0.93), 0.04, 0.032, "ch_armor", col, f"forearm.{sd}", seg=10)
    tube((0.31 * s, -0.025, 1.08), (0.34 * s, -0.035, 0.98), 0.006, 0.006, "ch_glow", None, f"forearm.{sd}", seg=5, glow=glow)
    ell((0.365 * s, -0.03, 0.855), (0.04, 0.025, 0.058), "ch_armor", col, f"hand.{sd}", seg=10, rings=6)
    for i in range(4):
        tube((0.365 * s + 0.012 * (i - 1.5) * s, -0.04 - 0.004 * i, 0.82), (0.368 * s + 0.014 * (i - 1.5) * s, -0.05, 0.76),
             0.007, 0.006, "ch_armor", joint, f"hand.{sd}", seg=5)


def harness(col, k=1.0):
    for s in (1, -1):
        tube((0.1 * s, -0.135 * k, 1.42), (-0.08 * s, -0.15 * k, 1.0), 0.014, 0.014, "ch_leather", col, "spine", seg=5, squash=0.4)
        tube((0.1 * s, 0.135 * k, 1.42), (0.12 * s, 0.13 * k, 1.0), 0.014, 0.014, "ch_leather", col, "spine", seg=5, squash=0.4)
    for s in (1, -1):
        tube((0.06 * s, -0.08, 0.93), (0.13 * s, 0.0, 0.72), 0.013, 0.013, "ch_leather", col, f"thigh.{'L' if s > 0 else 'R'}", seg=5)
        ring(0.7, 0.73, (0.09, 0.092), (0.09, 0.092), "ch_leather", col, f"thigh.{'L' if s > 0 else 'R'}", seg=12, thick=0.008,
             center=(0.105 * s, 0.005))


def knee_pads(col, kl=1.0):
    mirror(ell, (0.11, -0.045, 0.5), (0.06 * kl, 0.04 * kl, 0.07 * kl), "ch_armor", col, bone="shin.L", seg=10, rings=6)


def scarf(col, tails=True):
    ring(1.44, 1.53, (0.1, 0.095), (0.09, 0.09), "ch_cloth", col, "spine", seg=16, thick=0.03)
    if tails:
        tube((0.06, 0.08, 1.5), (0.2, 0.32, 1.44), 0.025, 0.018, "ch_cloth", col, "spine", seg=6, squash=0.3)
        tube((0.03, 0.09, 1.49), (0.1, 0.36, 1.36), 0.025, 0.016, "ch_cloth", col, "spine", seg=6, squash=0.3)


# ---------------------------------------------------------------- the cast

SKIN = {"pale": "e0b49a", "fair": "c99a7e", "tan": "a87452", "brown": "7a4a30", "dark": "4a2c1e"}

def C_relic():
    """Hacker, the veteran: grey hair and stubble, long dark coat with magenta trim, green goggles and headset,
    cigarette, retro keyboard deck strapped on with dangling cables, green ankle rings."""
    body({"regions": {"head": ("ch_skin", SKIN["pale"]), "hands": ("ch_skin", SKIN["pale"]), "torso": ("ch_cloth", "1a1c22"),
                      "arms": ("ch_cloth", "16181e"), "legs": ("ch_cloth", "1a1c22"), "feet": ("ch_leather", "121316")}, "bulk": 0.97})
    face(SKIN["pale"], brow="b8b8b8")
    hair("slick", "a8aaae")
    ell((0, -0.06, 1.64), (0.07, 0.05, 0.045), "ch_cloth", "8a8c90", "head", seg=12, rings=6, cut=("y", ">", 0.0))  # stubble
    goggles("2a2c30", lens="green", z=1.75)
    headphones("1e2026", glow="green")
    tube((0.06, 0.0, 1.69), (0.03, -0.1, 1.66), 0.004, 0.004, "ch_armor", "1e2026", "head", seg=5)  # mic boom
    tube((-0.02, -0.105, 1.645), (-0.06, -0.15, 1.635), 0.005, 0.005, "ch_cloth", "e8e4da", "head", seg=6)  # cigarette
    tube((-0.06, -0.15, 1.635), (-0.064, -0.154, 1.634), 0.006, 0.006, "ch_glow", None, "head", seg=6, glow="orange")
    coat("16181e", lining="2a0e1e", collar="16181e", trim="magenta", k=1.0, z_bot=0.36, flare=1.25)
    belt("101114", z=1.0)
    keyboard_deck(col="b8b0a0", glow="green")
    for i, (x, l) in enumerate(((0.12, 0.34), (-0.05, 0.4), (-0.15, 0.3))):  # dangling cables
        tube((x, -0.3, 1.07), (x * 1.2, -0.22, 1.07 - l), 0.006, 0.006, "ch_leather", ("2a2c30", "c83a2a", "1a1a1a")[i], "spine", seg=5)
    boots("121316", h=0.18)
    for s, side in ((1, "L"), (-1, "R")):  # glowing ankle rings
        ring(0.16, 0.185, (0.06, 0.064), (0.06, 0.064), "ch_glow", None, f"shin.{side}", seg=12, thick=0.006,
             center=(0.11 * s, 0.03), glow="green")
    return {"pose": "deck"}


def C_nova():
    """Hacker, the netrunner: magenta undercut, cyan visor, cropped yellow jacket, chrome arm, holo tablet,
    cargo pants with magenta stripes, neon sneakers. The default player figure (jacket tint = hoodie colour)."""
    body({"regions": {"head": ("ch_skin", SKIN["fair"]), "hands": ("ch_skin", SKIN["fair"]), "torso": ("ch_cloth", "141418"),
                      "arms": ("ch_cloth", "d8a820"), "legs": ("ch_cloth", "121216"), "feet": ("ch_leather", "1a1a22")},
          "bulk": 0.92, "legs": 0.95})
    face(SKIN["fair"])
    hair("undercut", "b03aa8")
    visor_band("cyan")
    tube((-0.1, 0.0, 1.72), (-0.06, -0.1, 1.66), 0.004, 0.004, "ch_glow", None, "head", seg=5, glow="magenta")  # ear piece
    ring(1.07, 1.1, (0.15, 0.108), (0.15, 0.108), "ch_skin", SKIN["fair"], None, seg=20, thick=0.004)  # bare midriff
    jacket("d8a820", accent="c02a8a", k=0.92, z_bot=1.14)
    cyber_arm("L", glow="magenta")
    for s, side in ((1, "L"), (-1, "R")):  # magenta stripe down each leg
        tube((0.18 * s, 0.0, 0.88), (0.16 * s, 0.01, 0.56), 0.005, 0.005, "ch_glow", None, f"thigh.{side}", seg=5, glow="magenta")
        tube((0.16 * s, 0.01, 0.48), (0.16 * s, 0.03, 0.2), 0.005, 0.005, "ch_glow", None, f"shin.{side}", seg=5, glow="magenta")
    knee_pads("2a2a32", kl=0.95)
    belt("1a1a20", z=0.98, pouches=2, pouch_col="2a2a32", k=0.95)
    boots("e8e4f0", h=0.12, sole="1a1a22", glow="cyan")
    tablet("L", "cyan", holo=True)
    return {"pose": "slate", "palette": "hoodie"}


def C_vector():
    """Hacker, the VR operator: VR headset, purple jacket with cyan circuit glow, forearm gauntlets,
    holo cubes floating between his hands, black pants with magenta/cyan glow lines."""
    body({"regions": {"head": ("ch_skin", SKIN["brown"]), "hands": ("ch_leather", "1a1a20"), "torso": ("ch_cloth", "3a2068"),
                      "arms": ("ch_cloth", "3a2068"), "legs": ("ch_cloth", "111216"), "feet": ("ch_leather", "16161c")}})
    face(SKIN["brown"])
    hair("buzz", "120e0c")
    bx((0, -0.1, 1.74), (0.17, 0.08, 0.07), "ch_armor", "1a1a22", "head", bevel=0.02)  # VR goggles
    bx((0, -0.142, 1.74), (0.14, 0.004, 0.03), "ch_glow", None, "head", bevel=0, glow="cyan")
    headphones("1a1a22", glow="violet")
    jacket("3a2068", accent="1a1a22", puffy=1.05)
    for s in (1, -1):  # circuit traces on the jacket front
        tube((0.08 * s, -0.16, 1.38), (0.08 * s, -0.16, 1.12), 0.004, 0.004, "ch_glow", None, "spine", seg=5, glow="cyan")
        tube((0.08 * s, -0.16, 1.12), (0.13 * s, -0.15, 1.02), 0.004, 0.004, "ch_glow", None, "spine", seg=5, glow="cyan")
    limb_armor("2a2c34", which=("forearm",), glow="cyan")
    gloves("1a1a20", cuff=False)
    for s, side in ((1, "L"), (-1, "R")):
        tube((0.17 * s, -0.04, 0.88), (0.15 * s, -0.04, 0.56), 0.005, 0.005, "ch_glow", None, f"thigh.{side}", seg=5,
             glow="magenta" if s > 0 else "cyan")
    belt("16161c", z=0.98)
    boots("16161c", h=0.16, glow="violet")
    for i, (x, z, r) in enumerate(((0.0, 1.16, 0.05), (0.08, 1.25, 0.035), (-0.08, 1.24, 0.03), (0.02, 1.32, 0.025))):
        bx((x, -0.36, z), (r, r, r), "ch_glow", None, "spine", bevel=0, glow=("green", "cyan", "green", "violet")[i],
           rot=(0.6, 0.4 * i, 0.7))
    return {"pose": "deck"}


def C_static():
    """Hacker, the masked scout: helmet whose visor runs green code, antennas, yellow-green camo parka with
    pink/teal patches, field radio in both hands, satellite dish and gadget box on the hip, cargo pants."""
    body({"regions": {"head": ("ch_armor", "1a1c20"), "hands": ("ch_leather", "1a1a1a"), "torso": ("ch_cloth", "1a1c1e"),
                      "arms": ("ch_cloth", "8a9428"), "legs": ("ch_cloth", "141518"), "feet": ("ch_leather", "1a1612")},
          "bulk": 1.04})
    helmet("1e2024", visor="green", visor_kind="plate", chin=True)
    for x in (0.06, 0.11):  # code rain on the visor plate
        bx((x - 0.08, -0.136, 1.72), (0.006, 0.004, 0.05), "ch_glow", None, "head", bevel=0, glow="green")
        bx((x - 0.02, -0.136, 1.745), (0.006, 0.004, 0.035), "ch_glow", None, "head", bevel=0, glow="green")
    tube((0.08, 0.02, 1.82), (0.12, 0.05, 2.02), 0.006, 0.003, "ch_armor", "2a2c30", "head", seg=5)
    tube((-0.07, 0.03, 1.83), (-0.09, 0.05, 1.96), 0.005, 0.003, "ch_armor", "2a2c30", "head", seg=5)
    tube((-0.09, 0.05, 1.96), (-0.09, 0.05, 1.975), 0.01, 0.01, "ch_glow", None, "head", seg=6, glow="red")
    jacket("8a9428", accent="5a6418", puffy=1.12, z_bot=0.72)
    for (x, z, c) in ((0.1, 1.3, "d04a8a"), (-0.12, 1.1, "2aa89a"), (0.12, 0.88, "2aa89a")):  # camo patches
        bx((x, -0.17 if z > 0.95 else -0.16, z), (0.07, 0.008, 0.06), "ch_cloth", c, "spine" if z > 0.95 else "hips", bevel=0.003)
    gloves("1a1a1a")
    belt("2a2418", z=0.95, k=1.1)
    ell((0.24, -0.02, 0.86), (0.07, 0.025, 0.07), "ch_armor", "b8bcc4", "hips", seg=12, rings=6, rot=(0, 0, 0.5),
        cut=("y", ">", 0.0))  # satellite dish
    tube((0.24, -0.04, 0.86), (0.26, -0.09, 0.86), 0.004, 0.004, "ch_armor", "2a2c30", "hips", seg=5)
    bx((-0.22, -0.02, 0.86), (0.07, 0.09, 0.1), "ch_armor", "2a2c30", "hips", bevel=0.008)  # gadget box
    bx((-0.225, -0.068, 0.88), (0.03, 0.004, 0.015), "ch_glow", None, "hips", bevel=0, glow="amber")
    knee_pads("2a2c30")
    boots("1a1612", h=0.24, chunky=1.1)
    bx((0, -0.33, 1.1), (0.2, 0.1, 0.14), "ch_armor", "2a2c30", "spine", bevel=0.012)  # field radio
    bx((0.0, -0.382, 1.12), (0.08, 0.004, 0.05), "ch_glow", None, "spine", bevel=0, glow="green")
    tube((0.07, -0.33, 1.17), (0.09, -0.33, 1.42), 0.005, 0.003, "ch_armor", "1a1a1a", "spine", seg=5)
    return {"pose": "deck"}


def C_patch():
    """Hacker 2, the gadgeteer: beanie, goggles, jumpsuit, antenna backpack, keyboard deck."""
    body({"regions": {"head": ("ch_skin", SKIN["pale"]), "hands": ("ch_leather", "222222"), "torso": ("ch_cloth", "8a6a1c"),
                      "arms": ("ch_cloth", "8a6a1c"), "legs": ("ch_cloth", "8a6a1c"), "feet": ("ch_leather", "4a2a1c")}, "bulk": 1.05})
    face(SKIN["pale"])
    hair("beanie", "b5481e")
    goggles("2a2c30", lens="green", z=1.745)
    jacket("8a6a1c", accent="1e5a5a", puffy=1.05)
    knee_pads("7a3a1e")
    boots("4a2a1c", h=0.2, chunky=1.15)
    gloves("222222")
    belt("3a2a1c", pouches=3, pouch_col="5a4024")
    antenna_pack("5a4a30")
    keyboard_deck()
    return {"pose": "deck"}


def C_cipher():
    """Hacker 3, the netrunner: long dark coat with cyan trim, dreadlocks, eye implant, chrome arm, laptop."""
    body({"regions": {"head": ("ch_skin", SKIN["dark"]), "hands": ("ch_skin", SKIN["dark"]), "torso": ("ch_cloth", "10141c"),
                      "arms": ("ch_cloth", "10141c"), "legs": ("ch_leather", "0e1118"), "feet": ("ch_leather", "0c0e12")}, "bulk": 0.94,
          "legs": 0.95})
    face(SKIN["dark"])
    hair("dreads", "15100c", bead="cyan")
    tube((-0.04, -0.09, 1.735), (-0.04, -0.12, 1.735), 0.022, 0.022, "ch_armor", "9aa0a8", "head", seg=10)
    tube((-0.04, -0.12, 1.735), (-0.04, -0.123, 1.735), 0.017, 0.017, "ch_glow", None, "head", seg=10, glow="cyan")
    bx((-0.09, -0.04, 1.75), (0.01, 0.08, 0.012), "ch_glow", None, "head", bevel=0, glow="cyan")
    coat("121822", lining="0e2a33", collar="121822", trim="cyan", k=0.95, z_bot=0.28, flare=1.3)
    cyber_arm("R", glow="cyan")
    boots("0c0e12", h=0.32)
    belt("0c0e12", z=1.0, k=0.95)
    laptop("cyan")
    return {"pose": "laptop"}


def C_breaker():
    """Hacker 4, the muscle: red bomber, headset, gas mask at the neck, knee armour, scanner, spider drone."""
    body({"regions": {"head": ("ch_skin", SKIN["tan"]), "hands": ("ch_leather", "1a1a1a"), "torso": ("ch_cloth", "16171a"),
                      "arms": ("ch_cloth", "8a1c22"), "legs": ("ch_cloth", "3a3a2a"), "feet": ("ch_leather", "3a2a1e")}, "bulk": 1.12,
          "legs": 1.05})
    face(SKIN["tan"], brow="1a1410")
    hair("buzz", "1a1410")
    headphones("2a2c30", glow="green")
    gasmask("2a2c30", lens="green", bone="spine", z=1.5)
    jacket("8a1c22", accent="2a2c30", k=1.08, puffy=1.12)
    for s in (1, -1):
        bx((0.12 * s, -0.16 * 1.12, 1.22), (0.08, 0.01, 0.02), "ch_glow", None, "spine", bevel=0, glow="green", rot=(0, 0.6 * s, 0))
    limb_armor("4a4c52", which=("shin",), kl=1.05)
    knee_pads("5a5c62", kl=1.05)
    boots("3a2a1e", h=0.24, chunky=1.15)
    gloves("1a1a1a")
    belt("2a2016", pouches=4, pouch_col="3a3020", k=1.12)
    tablet("R", "green", col="3a3c40")
    return {"pose": "scanner", "companion": "spider"}


def C_trooper():
    """Hunter 1, corp trooper: black and gold armour, red eye lenses, rifle. Nemesis trait Night owl."""
    body({"regions": {"head": ("ch_armor", "141416"), "hands": ("ch_leather", "141414"), "torso": ("ch_cloth", "141518"),
                      "arms": ("ch_cloth", "141518"), "legs": ("ch_cloth", "141518"), "feet": ("ch_leather", "101010")}, "bulk": 1.08})
    helmet("1a1a1d", eyes="red", visor=None, chin=True)
    tube((0.1, 0.02, 1.78), (0.11, 0.03, 1.92), 0.006, 0.004, "ch_armor", "222222", "head", seg=5)
    chest_plate("1a1b1e", k=1.08, glow="red", emblem="b8962e")
    pauldrons("b8962e", k=1.05, trim="red")
    limb_armor("b8962e", which=("shin", "thigh", "forearm"), k=1.05, glow="red")
    knee_pads("b8962e")
    boots("101010", h=0.24, chunky=1.1)
    gloves("141414")
    belt("1a1a1a", pouches=4, pouch_col="1e1e20", k=1.08)
    rifle(accent="b8962e", glow="red", scope=True)
    return {"pose": "rifle"}


def C_bulwark():
    """Hunter 2, riot heavy: power armour, amber visor, riot shield and arm cannon. Sent when wanted is high."""
    body({"regions": {"head": ("ch_armor", "141416"), "hands": ("ch_armor", "1a1b1e"), "torso": ("ch_armor", "1a1b1e"),
                      "arms": ("ch_armor", "1a1b1e"), "legs": ("ch_armor", "1a1b1e"), "feet": ("ch_armor", "141414")}, "bulk": 1.45,
          "legs": 1.4})
    helmet("1f2024", k=1.18, visor="amber", visor_kind="plate", chin=True)
    chest_plate("22242a", k=1.45, glow="amber", emblem="c88a1c", z=(1.05, 1.48))
    pauldrons("22242a", k=1.4, trim="amber", z=1.47)
    limb_armor("22242a", which=("shin", "thigh", "arm"), k=1.35, kl=1.35)
    knee_pads("2a2c32", kl=1.45)
    boots("141414", h=0.28, chunky=1.45)
    for s in (1, -1):
        bx((0.15 * s, -0.17 * 1.45, 1.36), (0.07, 0.008, 0.018), "ch_glow", None, "spine", bevel=0, glow="amber", rot=(0, 0.6 * s, 0))
    belt("16171a", pouches=4, pouch_col="2a2016", k=1.45, z=0.95)
    shield()
    arm_cannon()
    return {"pose": "shield", "scale": 1.1, "heavy": True}


def C_interceptor():
    """Hunter 3, fast pursuit: white and red armour, red visor, forearm blade, jets, recon drone. Trait Sprinter."""
    body({"regions": {"head": ("ch_armor", "e6e6e8"), "hands": ("ch_armor", "e6e6e8"), "torso": ("ch_cloth", "16161a"),
                      "arms": ("ch_cloth", "16161a"), "legs": ("ch_cloth", "16161a"), "feet": ("ch_armor", "e6e6e8")}, "bulk": 0.95,
          "legs": 0.95})
    helmet("e8e8ea", visor="red", visor_kind="slit", chin=True)
    bx((0, -0.12, 1.735), (0.14, 0.02, 0.05), "ch_armor", "141416", "head", bevel=0.01)
    bx((0, -0.13, 1.735), (0.1, 0.004, 0.016), "ch_glow", None, "head", bevel=0, glow="red")
    chest_plate("e8e8ea", k=0.95, glow="red")
    pauldrons("e8e8ea", k=0.9, trim="red")
    limb_armor("e8e8ea", which=("shin", "thigh", "forearm", "arm"), k=0.95, kl=0.95, glow="red")
    knee_pads("d0d0d4", kl=0.95)
    boots("e8e8ea", h=0.26, glow="red")
    belt("1a1a1a", pouches=2, pouch_col="2a2a2e", k=0.95)
    jetpack("dcdce0", "orange")
    bx((0.33, -0.03, 0.92), (0.006, 0.05, 0.36), "ch_glow", None, "forearm.L", bevel=0.002, glow="red", rot=(0.35, 0, 0))
    drone_body((-0.32, 0.05, 2.05), "e0e0e4", "red", scale=1.1, bone="spine")
    return {"pose": "blade"}


def C_agent():
    """Hunter 4, the corp agent: long black coat with red lining, slick hair, red cyber eye, chrome arm, SMG."""
    body({"regions": {"head": ("ch_skin", SKIN["fair"]), "hands": ("ch_leather", "0c0c0e"), "torso": ("ch_cloth", "1a1b1e"),
                      "arms": ("ch_cloth", "0e0e10"), "legs": ("ch_cloth", "0e0e10"), "feet": ("ch_leather", "0a0a0a")}})
    face(SKIN["fair"], brow="141010")
    hair("slick", "141010")
    ell((0.035, -0.088, 1.735), (0.02, 0.01, 0.02), "ch_armor", "6a6e74", "head", seg=10, rings=6)
    ell((0.035, -0.096, 1.735), (0.012, 0.006, 0.012), "ch_glow", None, "head", seg=8, rings=5, glow="red")
    tube((0.06, -0.08, 1.75), (0.09, -0.02, 1.72), 0.004, 0.004, "ch_glow", None, "head", seg=4, glow="red")
    chest_plate("222428", k=0.98, glow="red", z=(1.1, 1.42))
    coat("0c0c0e", lining="6a1418", collar="0c0c0e", k=1.0, z_bot=0.32, flare=1.35)
    cyber_arm("L", col="a8acb4", glow="red")
    boots("0a0a0a", h=0.2)
    gloves("0c0c0e")
    belt("0a0a0a", z=1.0)
    smg(glow="red")
    return {"pose": "pistol"}


def C_handler():
    """Hunter 5, K-9 handler: harness, gas mask and headset, red eye, robot dog on a leash. Trait Bloodhound."""
    body({"regions": {"head": ("ch_skin", SKIN["fair"]), "hands": ("ch_leather", "141414"), "torso": ("ch_cloth", "1c1f2a"),
                      "arms": ("ch_cloth", "1c1f2a"), "legs": ("ch_cloth", "1c1f2a"), "feet": ("ch_leather", "1a1410")}, "bulk": 1.05})
    face(SKIN["fair"], eye_glow=None)
    hair("buzz", "3a2a1c")
    headphones("2a2620")
    gasmask("2a2c30", lens="red")
    chest_plate("2a2c30", k=1.05, z=(1.12, 1.42))
    harness("6a1a22", k=1.05)
    pauldrons("2a2c30", k=0.95, trim="orange")
    limb_armor("2a2c30", which=("forearm",), glow="orange")
    knee_pads("2a2c30")
    boots("1a1410", h=0.26, chunky=1.1)
    gloves("141414")
    belt("1a1a1a", pouches=4, pouch_col="2a2620", k=1.05)
    tube((0.36, -0.05, 0.82), (0.5, -0.35, 0.62), 0.006, 0.006, "ch_leather", "8a6a2a", "hand.L", seg=5)
    return {"pose": "leash", "companion": "k9"}


def C_grenadier():
    """Hunter 6, heavy grenadier: red and black armour, gas-mask helmet, orange goggles, tanks, launcher."""
    body({"regions": {"head": ("ch_armor", "1a1a1c"), "hands": ("ch_leather", "141414"), "torso": ("ch_cloth", "1a1b1e"),
                      "arms": ("ch_cloth", "1a1b1e"), "legs": ("ch_cloth", "1a1b1e"), "feet": ("ch_leather", "141414")}, "bulk": 1.25,
          "legs": 1.2})
    helmet("1a1b1e", k=1.06, chin=False)
    goggles("2a2c30", lens="orange", z=1.745)
    gasmask("22242a", lens=None)
    chest_plate("6a1a20", k=1.25, glow="orange", z=(1.08, 1.46))
    pauldrons("2a2c32", k=1.2, trim="orange")
    limb_armor("6a1a20", which=("shin", "thigh", "forearm"), k=1.15, kl=1.2)
    for s in (1, -1):
        bx((0.11 * s, -0.075, 0.38), (0.06, 0.012, 0.12), "ch_armor", "c9a227", f"shin.{'L' if s > 0 else 'R'}", bevel=0.004)
    knee_pads("2a2c32", kl=1.2)
    boots("141414", h=0.26, chunky=1.25)
    gloves("141414")
    belt("2a2016", pouches=4, pouch_col="3a2a1e", k=1.25)
    tanks("3a3c40")
    launcher()
    return {"pose": "rifle", "heavy": True}


def C_marksman():
    """Hunter 7, marksman: red camo cloak, helmet with quad night-vision, long rifle. Trait Eagle eye."""
    body({"regions": {"head": ("ch_skin", SKIN["tan"]), "hands": ("ch_leather", "3a3226"), "torso": ("ch_cloth", "2a2a22"),
                      "arms": ("ch_cloth", "2a2a22"), "legs": ("ch_cloth", "3a3a2c"), "feet": ("ch_leather", "4a3424")}})
    face(SKIN["tan"])
    helmet("5a1a1e", k=1.0, chin=False)
    goggles("1a1a1a", lens="red", quad=True, z=1.765)
    ell((0, -0.06, 1.63), (0.085, 0.06, 0.05), "ch_cloth", "5a1a1e", "head", seg=12, rings=6)  # face wrap
    poncho("5a1a1e", trim=None, k=0.95, z_bot=0.62)
    ring(0.62, 0.635, (0.343, 0.249), (0.342, 0.248), "ch_cloth", "a8862a", None, seg=24, thick=0.006)
    knee_pads("3a3a2c")
    boots("4a3424", h=0.26)
    gloves("3a3226")
    sniper(glow="red")
    return {"pose": "rifle"}


def C_blade():
    """Hunter 8, the corp's assassin: carbon and gold armour, red eye slit, two glowing katanas. Legend nemesis."""
    body({"regions": {"head": ("ch_armor", "16171a"), "hands": ("ch_armor", "16171a"), "torso": ("ch_armor", "16171a"),
                      "arms": ("ch_armor", "16171a"), "legs": ("ch_armor", "16171a"), "feet": ("ch_armor", "16171a")}, "bulk": 0.98,
          "legs": 0.98})
    helmet("1a1b1e", visor="red", visor_kind="slit", chin=True, crest=False)
    ell((0, -0.1, 1.79), (0.08, 0.04, 0.04), "ch_armor", "c9a227", "head", seg=10, rings=6, cut=("y", ">", 0.0))
    chest_plate("16171a", k=0.98, glow="red", emblem="c9a227")
    pauldrons("c9a227", k=1.0, trim="red")
    limb_armor("1e1f22", which=("shin", "thigh", "forearm", "arm"), k=0.98, glow="red")
    knee_pads("c9a227", kl=0.98)
    boots("16171a", h=0.26, glow="red")
    ring(0.96, 1.02, (0.16, 0.12), (0.16, 0.12), "ch_cloth", "6a1418", None, seg=20, thick=0.012)  # sash
    scarf("6a1418")
    for s in (1, -1):
        tube((0.12 * s, 0.14, 0.9), (0.2 * s, 0.18, 1.35), 0.014, 0.014, "ch_leather", "111111", "spine", seg=6)
    katana("L"); katana("R")
    return {"pose": "blades"}


CAST = {
    # id: (builder, side, role in the design docs)
    "nova": C_nova, "relic": C_relic, "vector": C_vector, "static": C_static,
    "patch": C_patch, "cipher": C_cipher, "breaker": C_breaker,
    "trooper": C_trooper, "bulwark": C_bulwark, "interceptor": C_interceptor, "agent": C_agent,
    "handler": C_handler, "grenadier": C_grenadier, "marksman": C_marksman, "blade": C_blade,
}

# ---------------------------------------------------------------- carry poses + clips

POSES = {  # bone: (x, y, z) radians, added on every frame of every clip
    "slate": {"arm.L": (-0.35, 0, -0.1), "forearm.L": (-1.25, 0, 0.1), "arm.R": (-0.25, 0, 0.15), "forearm.R": (-0.9, 0, -0.2)},
    "deck": {"arm.L": (-0.3, 0, -0.15), "forearm.L": (-1.3, 0, 0.3), "arm.R": (-0.3, 0, 0.15), "forearm.R": (-1.3, 0, -0.3)},
    "laptop": {"arm.L": (-0.3, 0, -0.1), "forearm.L": (-1.3, 0, 0.1), "arm.R": (-0.25, 0, 0.1), "forearm.R": (-0.7, 0, -0.2)},
    "scanner": {"arm.R": (-0.3, 0, 0.1), "forearm.R": (-1.25, 0, -0.1)},
    "rifle": {"arm.L": (-0.45, 0, -0.25), "forearm.L": (-1.25, 0, 0.45), "arm.R": (-0.15, 0, 0.25), "forearm.R": (-1.0, 0, -0.35),
              "spine": (0.05, 0, 0)},
    "shield": {"arm.L": (-0.35, 0, -0.1), "forearm.L": (-0.9, 0, 0.1), "arm.R": (-0.2, 0, 0.1), "forearm.R": (-0.5, 0, 0)},
    "blade": {"forearm.L": (-0.3, 0, 0), "forearm.R": (-0.3, 0, 0)},
    "pistol": {"forearm.R": (-0.25, 0, 0)},
    "leash": {"arm.L": (-0.25, 0, 0), "forearm.L": (-0.5, 0, 0)},
    "blades": {"arm.L": (-0.2, 0, -0.2), "forearm.L": (-0.35, 0, 0), "arm.R": (-0.2, 0, 0.2), "forearm.R": (-0.35, 0, 0),
               "thigh.L": (-0.08, 0, 0), "thigh.R": (0.08, 0, 0)},
}
POSES.update({
    "mic": {"arm.L": (-0.3, 0, -0.2), "forearm.L": (-1.6, 0, 0.2), "arm.R": (-0.2, 0, 0.6), "forearm.R": (-1.8, 0, -0.3)},
    "staff": {"arm.R": (-0.25, 0, 0.1), "forearm.R": (-0.9, 0, 0), "forearm.L": (-0.6, 0, 0)},
    "guard": {"arm.L": (-0.4, 0, -0.15), "forearm.L": (-1.6, 0, 0.2), "arm.R": (-0.2, 0, 0.1), "forearm.R": (-1.0, 0, 0)},
    "cane": {"forearm.R": (-0.25, 0, 0)},
    "book": {"arm.L": (-0.3, 0, -0.1), "forearm.L": (-1.3, 0, 0.2), "forearm.R": (-0.2, 0, 0)},
    "carry_l": {"arm.L": (-0.3, 0, -0.1), "forearm.L": (-1.3, 0, 0.2)},
    "guitar": {"arm.L": (-0.3, 0, -0.2), "forearm.L": (-1.4, 0, 0.5), "arm.R": (-0.4, 0, 0.3), "forearm.R": (-1.6, 0, -0.6)},
})
CARRY_ARMS = {"mic": ("L", "R"), "staff": ("R",), "guard": ("L", "R"), "cane": ("R",), "book": ("L",), "carry_l": ("L",),
              "guitar": ("L", "R"),"slate": ("L",), "deck": ("L", "R"), "laptop": ("L",), "scanner": ("R",), "rifle": ("L", "R"), "shield": ("L",),
              "leash": ("L",)}


def make_rig(name):
    arm = bpy.data.armatures.new("rig")
    rig = bpy.data.objects.new(f"{name}_rig", arm)
    bpy.context.scene.collection.objects.link(rig)
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode="EDIT")
    for bname, h, t, parent in B.BONES:
        b = arm.edit_bones.new(bname)
        b.head, b.tail = h, t
        if parent:
            b.parent = arm.edit_bones[parent]
            b.use_connect = (Vector(arm.edit_bones[parent].tail) - Vector(h)).length < 1e-3
    bpy.ops.object.mode_set(mode="OBJECT")
    return rig


def soft_weights(fig):
    """Vertices without a rigid bone get the runner's nearest-two-segments weights."""
    segs = [(n, Vector(h), Vector(t)) for n, h, t, _ in B.BONES]
    for n, _, _ in segs:
        if n not in fig.vertex_groups:
            fig.vertex_groups.new(name=n)
    idx = {g.name: g.index for g in fig.vertex_groups}
    def dist(p, a, b):
        ab = b - a
        t = max(0.0, min(1.0, (p - a).dot(ab) / ab.length_squared))
        return (a + ab * t - p).length
    for v in fig.data.vertices:
        if len(v.groups):
            continue
        p = v.co
        ds = sorted(((dist(p, a, b), segs[i][0]) for i, (_, a, b) in enumerate(segs)))[:2]
        w0, w1 = 1 / (ds[0][0] + 1e-3) ** 2, 1 / (ds[1][0] + 1e-3) ** 2
        if ds[1][0] > ds[0][0] * 1.8:
            w0, w1 = 1.0, 0.0
        tot = w0 + w1
        fig.vertex_groups[idx[ds[0][1]]].add([v.index], w0 / tot, "REPLACE")
        if w1:
            fig.vertex_groups[idx[ds[1][1]]].add([v.index], w1 / tot, "REPLACE")


def clips(rig, meta):
    pose = POSES.get(meta.get("pose"), {})
    carry = CARRY_ARMS.get(meta.get("pose"), ())
    heavy = meta.get("heavy", False)
    rig.animation_data_create()

    def clip(name, frames, fn):
        act = bpy.data.actions.new(name)
        rig.animation_data.action = act
        for f in range(frames + 1):
            ph = f / frames * 2 * math.pi
            rots = fn(ph)
            for bname in [b[0] for b in B.BONES]:
                r = rots.get(bname, (0, 0, 0)); o = pose.get(bname, (0, 0, 0))
                pb = rig.pose.bones[bname]
                pb.rotation_mode = "XYZ"
                pb.rotation_euler = (r[0] + o[0], r[1] + o[1], r[2] + o[2])
                pb.keyframe_insert("rotation_euler", frame=f + 1)
            hb = rig.pose.bones["hips"]
            hb.location = (0, rots.get("_lift", 0.0), 0)
            hb.keyframe_insert("location", frame=f + 1)
        act.use_fake_user = True
        tr = rig.animation_data.nla_tracks.new(); tr.name = name
        tr.strips.new(name, 1, act)
        rig.animation_data.action = None

    def arms(d, amp):
        for sd, sgn in (("L", -1), ("R", 1)):
            k = 0.15 if sd in carry else 1.0
            d[f"arm.{sd}"] = (d.get(f"arm.{sd}", (0, 0, 0))[0] + sgn * amp * k, 0, 0)
        return d

    def walk(ph):
        s, c = math.sin(ph), math.cos(ph)
        st = 0.42 if heavy else 0.5
        d = {"thigh.L": (st * s, 0, 0), "thigh.R": (-st * s, 0, 0),
             "shin.L": (0.6 * max(0, -c), 0, 0), "shin.R": (0.6 * max(0, c), 0, 0),
             "spine": (0.06, 0, 0.06 * s), "head": (0, 0, -0.04 * s), "_lift": 0.02 * abs(math.cos(ph))}
        d = arms(d, 0.4 * s)
        for sd in ("L", "R"):
            if sd not in carry:
                d[f"forearm.{sd}"] = (-0.35, 0, 0)
        return d

    def run(ph):
        s, c = math.sin(ph), math.cos(ph)
        st = 0.7 if heavy else 0.85
        d = {"thigh.L": (st * s - 0.15, 0, 0), "thigh.R": (-st * s - 0.15, 0, 0),
             "shin.L": (1.2 * max(0, -c) + 0.25, 0, 0), "shin.R": (1.2 * max(0, c) + 0.25, 0, 0),
             "spine": (0.22, 0, 0.1 * s), "head": (-0.15, 0, -0.08 * s), "_lift": 0.05 * abs(math.cos(ph))}
        d = arms(d, 0.7 * s)
        for sd in ("L", "R"):
            if sd not in carry:
                d[f"forearm.{sd}"] = (-1.3, 0, 0)
        return d

    def idle(ph):
        s = math.sin(ph)
        return {"spine": (0.015 * s, 0, 0), "neck": (0.01 * s, 0, 0), "head": (0.02 * s, 0.03 * math.sin(ph * 0.5), 0),
                "arm.L": (0.0, 0, -0.025 * s), "arm.R": (0.0, 0, 0.025 * s)}

    clip("idle", 72, idle)
    clip("walk", 28 if heavy else 24, walk)
    clip("run", 18 if heavy else 16, run)


def export(path, objs):
    for o in bpy.context.selected_objects:
        o.select_set(False)
    for o in objs:
        o.select_set(True)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", use_selection=True, export_apply=True,
                              export_texcoords=True, export_normals=True, export_tangents=False, export_extras=True,
                              export_yup=True, export_lights=False, export_cameras=False, export_image_format="AUTO",
                              export_animations=True, export_skins=True, export_animation_mode="NLA_TRACKS",
                              export_vertex_color="ACTIVE", export_copyright="CC0-1.0, Survive the City PoC")


def build_character(cid):
    PARTS.clear()
    meta = (CAST.get(cid) or CITIZENS[cid])()
    fig = B.join(list(PARTS), cid)
    me = fig.data
    me.color_attributes.active_color = me.color_attributes["Col"]
    # one material slot per used material, in a fixed order (stable draw order across the cast)
    B.box_uv(fig)
    soft_weights(fig)
    rig = make_rig(cid)
    fig.parent = rig
    mod = fig.modifiers.new("rig", "ARMATURE"); mod.object = rig
    clips(rig, meta)
    crowd = cid in CITIZENS
    parts = B.lods(fig, ratios=(0.28, 0.1) if crowd else (0.32, 0.12))
    for p in parts[1:]:
        p.parent = rig
    # distant LODs collapse to fewer materials: crowd LOD1 = cloth + glow, crowd LOD2 = cloth only,
    # cast LOD2 = cloth + glow (the neon accents are how you read a hunter at night)
    if crowd:
        collapse(parts[1], keep_glow=True); collapse(parts[2], keep_glow=False)
    else:
        collapse(parts[2], keep_glow=True)
    sc = meta.get("scale", 1.0)
    rig.scale = (sc, sc, sc)
    rig["role"] = cid
    tris = [sum(len(p.vertices) - 2 for p in o.data.polygons) for o in parts]
    print(f"{cid}: tris LOD0/1/2 = {tris}, materials = {[[m.name for m in o.data.materials] for o in parts]}")
    return rig, parts, meta


def collapse(ob, keep_glow):
    """Fold every non-glow face into ch_cloth (vertex colour keeps the look); glow faces either stay on
    ch_glow or take their neon colour as vertex colour on ch_cloth. Unused slots are dropped."""
    me = ob.data
    names = [m.name for m in me.materials]
    cloth = names.index("ch_cloth")
    glow = names.index("ch_glow") if "ch_glow" in names else -1
    col = me.color_attributes["Col"]
    uv = me.uv_layers[0].data
    for p in me.polygons:
        if p.material_index == glow:
            if keep_glow:
                continue
            idx = min(7, int(uv[p.loop_indices[0]].uv[0] * 8))
            c = B.hexcol(B.NEON_HEX[idx])
            srgb = tuple((x * 12.92 if x <= 0.0031308 else 1.055 * x ** (1 / 2.4) - 0.055) for x in c[:3]) + (1.0,)
            for li in p.loop_indices:
                col.data[li].color_srgb = srgb
        p.material_index = cloth
    used = {p.material_index for p in me.polygons}
    for i in reversed(range(len(me.materials))):
        if i not in used:
            me.materials.pop(index=i)


# ---------------------------------------------------------------- citizens (crowd NPCs)
# Same rig, same five materials, but a lighter body (subsurf 1) and LODs that collapse to 2 and 1 draws.
# Role = the game's NPC roles (src/survival/city.ts: worker, cleaner, visitor, local).

def cbody(skin, top, legs, feet="1a1a1a", hands=None, arms=None, bulk=1.0, lg=1.0, head="ch_skin"):
    body({"regions": {"head": (head, skin), "hands": hands or ("ch_skin", skin), "torso": ("ch_cloth", top),
                      "arms": arms or ("ch_cloth", top), "legs": ("ch_cloth", legs), "feet": ("ch_leather", feet)},
          "bulk": bulk, "legs": lg, "subsurf": 1})


def Z_reporter():
    """Press: navy field jacket with yellow stripes, headset, camera on the shoulder, mic."""
    cbody(SKIN["fair"], "1a2238", "2a3448", feet="3a2a1c")
    face(SKIN["fair"], brow="3a2a1c"); hair("buzz", "4a3020"); headphones("1a1a1a")
    jacket("1c2640", accent="c9a227", puffy=1.05)
    bx((0.07, -0.15, 1.22), (0.08, 0.01, 0.03), "ch_cloth", "e8e8e8", "spine", bevel=0.002)
    bx((-0.07, -0.15, 1.22), (0.06, 0.01, 0.03), "ch_glow", None, "spine", bevel=0, glow="red")
    knee_pads("2a2c30"); boots("3a2a1c", h=0.2); belt("1a1a1a", pouches=3, pouch_col="22262e")
    bx((-0.22, -0.02, 1.62), (0.12, 0.3, 0.14), "ch_armor", "1a1b1e", "arm.R", bevel=0.02)
    tube((-0.22, -0.17, 1.62), (-0.22, -0.24, 1.62), 0.05, 0.055, "ch_armor", "111111", "arm.R", seg=12)
    tube((-0.22, -0.24, 1.62), (-0.22, -0.245, 1.62), 0.045, 0.045, "ch_glow", None, "arm.R", seg=12, glow="cyan")
    tube((0.3, -0.25, 1.25), (0.3, -0.3, 1.4), 0.018, 0.03, "ch_armor", "141414", "spine", seg=8)
    bx((0.3, -0.27, 1.3), (0.05, 0.05, 0.03), "ch_glow", None, "spine", bevel=0, glow="red")
    return {"pose": "mic", "role": "visitor"}


def Z_monk():
    """Street monk: saffron and maroon robe with circuit trim, visor, bead necklace, staff."""
    cbody(SKIN["tan"], "c9862a", "5a1a1e", feet=SKIN["tan"], head="ch_skin")
    face(SKIN["tan"]); visor_band("cyan", col="1a1a1e")
    ell((0, 0.008, 1.76), (0.096, 0.107, 0.09), "ch_skin", SKIN["tan"], "head", seg=14, rings=8, cut=("z", "<", 0.0))
    ring(0.1, 1.0, (0.22, 0.17), (0.16, 0.12), "ch_cloth", "8a5a1e", None, seg=22, thick=0.012)
    ring(1.0, 1.44, (0.165, 0.125), (0.19, 0.13), "ch_cloth", "b8862a", None, seg=22, thick=0.02)
    tube((0.12, -0.13, 1.44), (-0.15, -0.14, 0.95), 0.05, 0.05, "ch_cloth", "6a1a1e", "spine", seg=8, squash=0.3)
    tube((-0.1, -0.15, 1.3), (-0.12, -0.16, 0.95), 0.004, 0.004, "ch_glow", None, "spine", seg=4, glow="cyan")
    ring(0.97, 1.02, (0.17, 0.13), (0.17, 0.13), "ch_cloth", "4a3020", None, seg=18, thick=0.01)
    ring(1.3, 1.46, (0.13, 0.12), (0.09, 0.09), "ch_leather", "4a2a1a", "spine", seg=14, thick=0.012)
    tube((-0.36, -0.06, 0.0), (-0.36, -0.06, 2.0), 0.014, 0.014, "ch_leather", "5a3a20", "hand.R", seg=6)
    bx((-0.36, -0.06, 2.02), (0.03, 0.02, 0.14), "ch_glow", None, "hand.R", bevel=0, glow="cyan")
    tube((-0.36, -0.06, 1.95), (-0.36, -0.06, 2.12), 0.035, 0.02, "ch_armor", "3a3c40", "hand.R", seg=6)
    return {"pose": "staff", "role": "visitor"}


def Z_fighter():
    """Pit fighter: bare chest, green armour harness, champion belt, cyber gauntlets."""
    cbody(SKIN["tan"], SKIN["tan"], "2a2a20", feet="1a1a1a", bulk=1.3, lg=1.25, arms=("ch_skin", SKIN["tan"]))
    face(SKIN["tan"], brow="1a1410"); hair("buzz", "2a2018")
    bx((0, -0.17, 1.32), (0.36, 0.05, 0.2), "ch_armor", "4a7a2a", "spine", bevel=0.02)
    pauldrons("4a7a2a", k=1.3)
    for s in (1, -1):
        tube((0.29 * s, 0.02, 1.17), (0.36 * s, -0.02, 0.9), 0.075, 0.07, "ch_armor", "4a4c52", f"forearm.{'L' if s > 0 else 'R'}", seg=10)
        ell((0.37 * s, -0.03, 0.85), (0.06, 0.05, 0.065), "ch_armor", "3a3c42", f"hand.{'L' if s > 0 else 'R'}", seg=10, rings=6)
        bx((0.36 * s, -0.08, 1.0), (0.03, 0.006, 0.08), "ch_glow", None, f"forearm.{'L' if s > 0 else 'R'}", bevel=0, glow="cyan")
    ring(0.92, 1.02, (0.2, 0.15), (0.2, 0.15), "ch_leather", "1a1a1a", None, seg=20, thick=0.012)
    bx((0, -0.16, 0.97), (0.18, 0.02, 0.11), "ch_armor", "c9a227", "hips", bevel=0.01)
    knee_pads("4a4c52", kl=1.25); boots("1a1a1a", h=0.18, chunky=1.2)
    return {"pose": "guard", "role": "local", "scale": 1.04}


def Z_aristocrat():
    """Corp heir: white and navy tailcoat with gold trim, gold cyber hands, cane, gold drone."""
    cbody(SKIN["pale"], "e8e4da", "141a30", feet="0a0a0a", hands=("ch_armor", "c9a227"))
    face(SKIN["pale"], brow="141010"); hair("slick", "1a1a1a")
    coat("e8e4da", lining="141a30", collar="141a30", k=0.95, z_bot=0.5, flare=1.15)
    for s in (1, -1):
        tube((0.06 * s, -0.135, 1.42), (0.08 * s, -0.17, 0.55), 0.006, 0.006, "ch_armor", "c9a227", "spine", seg=4)
    tube((-0.37, -0.05, 0.0), (-0.37, -0.05, 0.84), 0.01, 0.01, "ch_armor", "c9a227", "hand.R", seg=6)
    boots("0a0a0a", h=0.12)
    drone_body((0.35, 0.1, 1.95), "c9a227", "cyan", scale=0.8, bone="spine")
    return {"pose": "cane", "role": "visitor"}


def Z_fixer():
    """Fixer: teal coat with fur collar and violet circuit trim, shades, gold cane, glowing book."""
    cbody(SKIN["tan"], "2a1a3a", "141414", feet="0a0a0a")
    face(SKIN["tan"], brow="141010"); hair("slick", "1a1018")
    bx((0, -0.1, 1.735), (0.15, 0.02, 0.035), "ch_armor", "050507", "head", bevel=0.01)
    coat("1a4a4a", lining="3a1a5a", collar=None, trim="violet", k=1.0, z_bot=0.3, flare=1.3)
    ring(1.38, 1.56, (0.2, 0.17), (0.14, 0.13), "ch_cloth", "8a8478", "spine", seg=18, gap=1.2, thick=0.05)
    tube((-0.37, -0.05, 0.0), (-0.37, -0.05, 0.84), 0.012, 0.012, "ch_armor", "c9a227", "hand.R", seg=6)
    bx((0.22, -0.3, 1.15), (0.2, 0.14, 0.03), "ch_armor", "2a1a1a", "spine", bevel=0.005, rot=(0.4, 0, 0.3))
    bx((0.22, -0.31, 1.17), (0.17, 0.11, 0.004), "ch_glow", None, "spine", bevel=0, glow="cyan", rot=(0.4, 0, 0.3))
    boots("0a0a0a", h=0.14)
    return {"pose": "book", "role": "visitor"}


def Z_ripperdoc():
    """Back-alley ripperdoc: stained apron with a hazard print, loupe goggles, chrome arm, glowing canister."""
    cbody(SKIN["fair"], "4a5a5a", "2a2a26", feet="3a2a1c")
    face(SKIN["fair"], brow="6a6a6a"); hair("buzz", "6a6a6a")
    goggles("3a3c40", lens="cyan", z=1.76)
    ring(0.55, 1.4, (0.2, 0.15), (0.17, 0.13), "ch_cloth", "c8c0a0", None, seg=20, gap=3.4, thick=0.008)
    bx((0, -0.16, 1.15), (0.09, 0.006, 0.09), "ch_glow", None, "spine", bevel=0, glow="amber")
    belt("3a2a1c", pouches=4, pouch_col="4a3a28")
    cyber_arm("R", col="9aa0a8", glow="red")
    tube((0.37, -0.03, 0.62), (0.37, -0.03, 0.8), 0.05, 0.05, "ch_armor", "6a6e74", "hand.L", seg=10)
    tube((0.37, -0.03, 0.64), (0.37, -0.03, 0.78), 0.042, 0.042, "ch_glow", None, "hand.L", seg=10, glow="cyan")
    knee_pads("2a2a26"); boots("3a2a1c", h=0.24)
    return {"pose": None, "role": "local"}


def Z_medic():
    """Trauma medic: white, blue and orange suit, helmet with goggles, med pack, injector."""
    cbody(SKIN["fair"], "1e3a7a", "1e3a7a", feet="1a1a1a", hands=("ch_leather", "1a1a1a"))
    face(SKIN["fair"])
    helmet("e8e8ea", k=0.98, chin=False); goggles("ff6a00", lens="cyan", z=1.77)
    chest_plate("e8e8ea", k=0.98, z=(1.12, 1.42))
    bx((0, -0.17, 1.3), (0.06, 0.006, 0.02), "ch_glow", None, "spine", bevel=0, glow="cyan")
    bx((0, -0.17, 1.3), (0.02, 0.006, 0.06), "ch_glow", None, "spine", bevel=0, glow="cyan")
    pauldrons("e8e8ea", k=0.95, trim="orange")
    limb_armor("e8e8ea", which=("shin", "forearm"), glow="cyan")
    knee_pads("e8e8ea"); boots("1a1a1a", h=0.24); belt("1a1a1a", pouches=4, pouch_col="2a2c30")
    tanks("d0d0d4", hose_glow="cyan")
    smg(col="e0e0e4", glow="green")
    return {"pose": "pistol", "role": "worker"}


def Z_scavenger():
    """Scrapper: welding mask pushed up, patched parka, scrap backpack, cutting torch."""
    cbody(SKIN["tan"], "6a5a3a", "3a3a2a", feet="4a3424", hands=("ch_leather", "4a3424"))
    face(SKIN["tan"], brow="2a2018")
    bx((0, -0.02, 1.83), (0.2, 0.22, 0.08), "ch_armor", "4a3a2a", "head", bevel=0.02, rot=(-0.5, 0, 0))
    ring(1.76, 1.8, (0.102, 0.112), (0.102, 0.112), "ch_cloth", "6a2a1a", "head", seg=14, thick=0.01)
    jacket("6a5a3a", accent="3a4a5a", k=1.05, puffy=1.1)
    bx((0.1, -0.16, 1.2), (0.08, 0.01, 0.08), "ch_cloth", "4a6a8a", "spine", bevel=0.003)
    backpack("4a5a3a", w=0.34, h=0.46, d=0.18)
    tube((0.12, 0.28, 1.45), (0.15, 0.3, 1.75), 0.008, 0.005, "ch_armor", "333333", "spine", seg=5)
    knee_pads("5a5c62"); boots("4a3424", h=0.24, chunky=1.15); belt("2a2016", pouches=3, pouch_col="4a3a28")
    tube((-0.37, -0.06, 0.82), (-0.38, -0.3, 0.7), 0.02, 0.012, "ch_armor", "6a6e74", "hand.R", seg=8)
    tube((-0.38, -0.3, 0.7), (-0.38, -0.31, 0.695), 0.011, 0.011, "ch_glow", None, "hand.R", seg=8, glow="orange")
    return {"pose": None, "role": "cleaner"}


def Z_cook():
    """Street-food cook: apron over an orange shirt, towel, eye implant, chrome arm, noodle box, spatula."""
    cbody(SKIN["tan"], "b8561e", "2a3440", feet="3a4a2a", bulk=1.15)
    face(SKIN["tan"], brow="1a1410"); hair("buzz", "1a1410")
    tube((0.04, -0.09, 1.735), (0.04, -0.115, 1.735), 0.02, 0.02, "ch_armor", "6a6e74", "head", seg=10)
    tube((0.04, -0.115, 1.735), (0.04, -0.118, 1.735), 0.015, 0.015, "ch_glow", None, "head", seg=10, glow="cyan")
    ring(0.6, 1.35, (0.22, 0.16), (0.2, 0.15), "ch_cloth", "8a8270", None, seg=20, gap=3.6, thick=0.008)
    bx((0.12, 0.0, 1.42), (0.08, 0.3, 0.03), "ch_cloth", "e0dcd0", "spine", bevel=0.01)
    cyber_arm("R", col="9aa0a8", glow="cyan")
    bx((0.26, -0.3, 1.15), (0.09, 0.09, 0.1), "ch_cloth", "f0ece0", "spine", bevel=0.01, taper=(1.2, 1.2))
    bx((0.26, -0.3, 1.205), (0.06, 0.06, 0.004), "ch_glow", None, "spine", bevel=0, glow="amber")
    tube((-0.37, -0.05, 0.82), (-0.38, -0.12, 0.62), 0.008, 0.008, "ch_armor", "2a2c30", "hand.R", seg=5)
    bx((-0.38, -0.13, 0.6), (0.006, 0.06, 0.07), "ch_armor", "b0b4ba", "hand.R", bevel=0.002)
    boots("3a4a2a", h=0.3)
    return {"pose": "carry_l", "role": "worker"}


def Z_office():
    """Office worker: navy suit, loose tie, lanyard, orange headphones at the neck, briefcase, coffee."""
    cbody(SKIN["fair"], "1a2238", "1a2238", feet="4a2a1c")
    face(SKIN["fair"], brow="3a2a1c"); hair("slick", "3a2a1c")
    jacket("1a2238", accent=None, k=1.0, puffy=1.0, collar=False, z_bot=0.86)
    bx((0, -0.15, 1.3), (0.06, 0.01, 0.24), "ch_cloth", "e8e8e8", "spine", bevel=0.003)
    bx((0, -0.158, 1.28), (0.03, 0.006, 0.22), "ch_cloth", "1a1a2a", "spine", bevel=0.002)
    ring(1.44, 1.5, (0.12, 0.11), (0.12, 0.11), "ch_armor", "e06a1e", "spine", seg=14, thick=0.03)
    bx((-0.38, -0.04, 0.66), (0.08, 0.36, 0.26), "ch_armor", "2a2c30", "hand.R", bevel=0.02)
    bx((-0.425, -0.04, 0.68), (0.004, 0.2, 0.02), "ch_glow", None, "hand.R", bevel=0, glow="cyan")
    tube((0.25, -0.3, 1.1), (0.25, -0.3, 1.22), 0.035, 0.04, "ch_cloth", "f0ece0", "spine", seg=10)
    boots("4a2a1c", h=0.1)
    return {"pose": "carry_l", "role": "worker"}


def Z_courier():
    """Delivery rider: neon yellow and magenta windbreaker, cap and goggles, insulated box pack, phone."""
    cbody(SKIN["brown"], "c8e02a", "2a3440", feet="3a3a44", arms=("ch_skin", SKIN["brown"]))
    face(SKIN["brown"])
    hair("buzz", "1a1410")
    ell((0, 0.0, 1.78), (0.105, 0.115, 0.07), "ch_cloth", "c8e02a", "head", seg=14, rings=8, cut=("z", "<", 0.0))
    bx((0, -0.12, 1.79), (0.14, 0.1, 0.012), "ch_cloth", "d02a8a", "head", bevel=0.004)
    goggles("2a2c30", lens=None, lens_col="2a3a4a", z=1.745)
    jacket("c8e02a", accent="d02a8a", puffy=1.08)
    ring(0.62, 0.9, (0.17, 0.125), (0.16, 0.12), "ch_cloth", "2a3440", None, seg=18, thick=0.02)
    knee_pads("1a1a1a"); boots("3a3a44", h=0.12, glow="magenta")
    bx((0, 0.3, 1.2), (0.42, 0.3, 0.42), "ch_cloth", "d0581e", "spine", bevel=0.03)
    bx((0, 0.452, 1.08), (0.3, 0.004, 0.03), "ch_glow", None, "spine", bevel=0, glow="amber")
    bx((0.26, -0.3, 1.18), (0.08, 0.012, 0.15), "ch_armor", "1a1a1a", "spine", bevel=0.006, rot=(0.3, 0, 0.3))
    bx((0.26, -0.31, 1.18), (0.065, 0.004, 0.12), "ch_glow", None, "spine", bevel=0, glow="cyan", rot=(0.3, 0, 0.3))
    return {"pose": "carry_l", "role": "worker"}


def Z_busker():
    """Busker: green-streaked hair under a beanie, denim vest, cargo pants, guitar, small amp."""
    cbody(SKIN["fair"], "2a2a26", "3a4a2a", feet="6a3a2a", arms=("ch_skin", SKIN["fair"]))
    face(SKIN["fair"]); hair("beanie", "3a4a3a")
    for s in (1, -1):
        tube((0.09 * s, -0.04, 1.72), (0.11 * s, -0.03, 1.55), 0.03, 0.015, "ch_cloth", "3a8a6a", "head", seg=6)
    ring(1.0, 1.44, (0.18, 0.13), (0.205, 0.14), "ch_cloth", "3a5a8a", None, seg=20, gap=0.4, thick=0.02)
    bx((0.08, -0.15, 1.28), (0.02, 0.004, 0.02), "ch_glow", None, "spine", bevel=0, glow="magenta")
    boots("6a3a2a", h=0.16)
    ell((0.05, -0.2, 1.08), (0.18, 0.06, 0.15), "ch_leather", "8a4a1e", "spine", seg=14, rings=8, rot=(0, 0.8, 0))
    tube((-0.05, -0.21, 1.15), (-0.42, -0.21, 1.46), 0.022, 0.018, "ch_leather", "3a2010", "spine", seg=6)
    tube((0.12, -0.23, 1.0), (0.0, -0.23, 1.13), 0.03, 0.03, "ch_glow", None, "spine", seg=8, glow="magenta", caps=True)
    tube((0.1, -0.12, 1.44), (-0.15, 0.13, 0.95), 0.01, 0.01, "ch_leather", "1a1a1a", "spine", seg=5, squash=0.4)
    bx((-0.3, -0.05, 0.62), (0.14, 0.1, 0.16), "ch_armor", "2a2c30", "thigh.R", bevel=0.01)
    bx((-0.3, -0.103, 0.64), (0.08, 0.004, 0.08), "ch_glow", None, "thigh.R", bevel=0, glow="green")
    return {"pose": "guitar", "role": "local"}


CITIZENS = {"reporter": Z_reporter, "monk": Z_monk, "fighter": Z_fighter, "aristocrat": Z_aristocrat,
            "fixer": Z_fixer, "ripperdoc": Z_ripperdoc, "medic": Z_medic, "scavenger": Z_scavenger,
            "cook": Z_cook, "office": Z_office, "courier": Z_courier, "busker": Z_busker}


# ---------------------------------------------------------------- companions

def k9():
    """Robot K-9 for the handler: armoured quadruped, red eyes, 11-bone rig, walk + idle."""
    PARTS.clear()
    bones = [("root", (0, 0, 0.42), (0, -0.1, 0.42), None), ("chest", (0, -0.1, 0.42), (0, -0.3, 0.45), "root"),
             ("neck", (0, -0.3, 0.45), (0, -0.38, 0.58), "chest"), ("head", (0, -0.38, 0.58), (0, -0.55, 0.56), "neck"),
             ("tail", (0, 0.22, 0.45), (0, 0.42, 0.5), "root")]
    for s, sd in ((1, "L"), (-1, "R")):
        for leg, y in (("f", -0.26), ("b", 0.18)):
            bones += [(f"{leg}up.{sd}", (0.09 * s, y, 0.4), (0.1 * s, y + 0.02, 0.2), "chest" if leg == "f" else "root"),
                      (f"{leg}lo.{sd}", (0.1 * s, y + 0.02, 0.2), (0.1 * s, y - 0.02, 0.0), f"{leg}up.{sd}")]
    gold, blk = "b8962e", "1a1b1e"
    ell((0, -0.02, 0.44), (0.11, 0.3, 0.1), "ch_armor", blk, "root", seg=14, rings=8)
    bx((0, -0.18, 0.5), (0.2, 0.16, 0.06), "ch_armor", gold, "chest", bevel=0.02)
    bx((0, -0.19, 0.46), (0.22, 0.005, 0.016), "ch_glow", None, "chest", bevel=0, glow="red")
    tube((0, -0.3, 0.45), (0, -0.38, 0.58), 0.05, 0.045, "ch_armor", blk, "neck", seg=10)
    ell((0, -0.44, 0.58), (0.06, 0.09, 0.055), "ch_armor", blk, "head", seg=12, rings=7)
    bx((0, -0.53, 0.55), (0.06, 0.1, 0.045), "ch_armor", blk, "head", bevel=0.012)
    for s in (1, -1):
        tube((0.035 * s, -0.42, 0.62), (0.045 * s, -0.4, 0.7), 0.02, 0.002, "ch_armor", blk, "head", seg=5)
        ell((0.035 * s, -0.5, 0.6), (0.012, 0.008, 0.008), "ch_glow", None, "head", seg=8, rings=5, glow="red")
    tube((0, 0.22, 0.45), (0, 0.42, 0.5), 0.015, 0.008, "ch_armor", blk, "tail", seg=6)
    for s, sd in ((1, "L"), (-1, "R")):
        for leg, y in (("f", -0.26), ("b", 0.18)):
            tube((0.09 * s, y, 0.42), (0.1 * s, y + 0.02, 0.2), 0.04, 0.03, "ch_armor", gold if leg == "f" else blk, f"{leg}up.{sd}", seg=8)
            tube((0.1 * s, y + 0.02, 0.2), (0.1 * s, y - 0.02, 0.02), 0.025, 0.02, "ch_armor", blk, f"{leg}lo.{sd}", seg=8)
            ell((0.1 * s, y - 0.04, 0.02), (0.03, 0.045, 0.02), "ch_armor", blk, f"{leg}lo.{sd}", seg=8, rings=5)
    bx((0.0, 0.05, 0.53), (0.12, 0.2, 0.03), "ch_armor", gold, "root", bevel=0.01)
    fig = B.join(list(PARTS), "k9")
    B.box_uv(fig)
    arm = bpy.data.armatures.new("rig"); rig = bpy.data.objects.new("k9_rig", arm)
    bpy.context.scene.collection.objects.link(rig); bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode="EDIT")
    for n, h, t, p in bones:
        b = arm.edit_bones.new(n); b.head, b.tail = h, t
        if p:
            b.parent = arm.edit_bones[p]
    bpy.ops.object.mode_set(mode="OBJECT")
    fig.parent = rig
    m = fig.modifiers.new("rig", "ARMATURE"); m.object = rig
    rig.animation_data_create()
    def clip(name, frames, fn):
        act = bpy.data.actions.new(name); rig.animation_data.action = act
        for f in range(frames + 1):
            ph = f / frames * 2 * math.pi
            for bn, r in fn(ph).items():
                pb = rig.pose.bones[bn]; pb.rotation_mode = "XYZ"; pb.rotation_euler = r
                pb.keyframe_insert("rotation_euler", frame=f + 1)
        act.use_fake_user = True
        tr = rig.animation_data.nla_tracks.new(); tr.name = name; tr.strips.new(name, 1, act)
        rig.animation_data.action = None
    def walk(ph):
        s = math.sin(ph); d = {}
        for sd, o in (("L", 0), ("R", math.pi)):
            d[f"fup.{sd}"] = (0.4 * math.sin(ph + o), 0, 0); d[f"bup.{sd}"] = (0.4 * math.sin(ph + o + math.pi), 0, 0)
            d[f"flo.{sd}"] = (-0.3 * max(0, math.cos(ph + o)), 0, 0); d[f"blo.{sd}"] = (0.3 * max(0, math.cos(ph + o)), 0, 0)
        d["tail"] = (0, 0, 0.3 * s); d["head"] = (0.05 * s, 0, 0)
        return d
    def idle(ph):
        s = math.sin(ph)
        return {"tail": (0, 0, 0.5 * s), "head": (0.04 * s, 0, 0.1 * math.sin(ph * 0.5)), "neck": (0.03 * s, 0, 0)}
    clip("idle", 48, idle); clip("walk", 20, walk); clip("run", 12, walk)
    parts = B.lods(fig, ratios=(0.4, 0.12))
    for p in parts[1:]:
        p.parent = rig
    return rig, parts


def spider():
    """Breaker's spider drone: a small four-legged scout with a green eye; idle + walk."""
    PARTS.clear()
    col = "6a6e76"
    ell((0, 0, 0.14), (0.08, 0.1, 0.05), "ch_armor", col, "root", seg=12, rings=7)
    bx((0, -0.06, 0.15), (0.08, 0.06, 0.05), "ch_armor", "3a3c40", "root", bevel=0.01)
    tube((0, -0.09, 0.15), (0, -0.1, 0.15), 0.018, 0.018, "ch_glow", None, "root", seg=10, glow="green")
    tube((0.03, 0.04, 0.18), (0.05, 0.06, 0.32), 0.004, 0.003, "ch_armor", "222222", "root", seg=5)
    bones = [("root", (0, 0, 0.14), (0, -0.1, 0.14), None)]
    for i, (x, y) in enumerate(((1, -1), (-1, -1), (1, 1), (-1, 1))):
        n = f"leg{i}"
        bones.append((n, (0.06 * x, 0.06 * y, 0.14), (0.16 * x, 0.12 * y, 0.0), "root"))
        tube((0.06 * x, 0.06 * y, 0.14), (0.13 * x, 0.1 * y, 0.2), 0.012, 0.01, "ch_armor", col, n, seg=6)
        tube((0.13 * x, 0.1 * y, 0.2), (0.17 * x, 0.13 * y, 0.0), 0.01, 0.006, "ch_armor", "2a2c30", n, seg=6)
    fig = B.join(list(PARTS), "spider")
    B.box_uv(fig)
    arm = bpy.data.armatures.new("rig"); rig = bpy.data.objects.new("spider_rig", arm)
    bpy.context.scene.collection.objects.link(rig); bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode="EDIT")
    for n, h, t, p in bones:
        b = arm.edit_bones.new(n); b.head, b.tail = h, t
        if p:
            b.parent = arm.edit_bones[p]
    bpy.ops.object.mode_set(mode="OBJECT")
    fig.parent = rig
    m = fig.modifiers.new("rig", "ARMATURE"); m.object = rig
    rig.animation_data_create()
    for name, frames, amp in (("idle", 48, 0.05), ("walk", 12, 0.35)):
        act = bpy.data.actions.new(name); rig.animation_data.action = act
        for f in range(frames + 1):
            ph = f / frames * 2 * math.pi
            for i in range(4):
                pb = rig.pose.bones[f"leg{i}"]; pb.rotation_mode = "XYZ"
                pb.rotation_euler = (amp * math.sin(ph + (i % 2) * math.pi), 0, 0)
                pb.keyframe_insert("rotation_euler", frame=f + 1)
        act.use_fake_user = True
        tr = rig.animation_data.nla_tracks.new(); tr.name = name; tr.strips.new(name, 1, act)
        rig.animation_data.action = None
    parts = B.lods(fig, ratios=(0.5, 0.2))
    for p in parts[1:]:
        p.parent = rig
    return rig, parts


COMPANIONS = {"k9": k9, "spider": spider}


def export_material_library(path):
    """The five shared materials on five tiny quads. Character GLBs ship without textures and the game
    swaps their materials for these by name, so the whole cast costs one set of textures on the GPU."""
    objs = []
    for i, m in enumerate(("ch_cloth", "ch_leather", "ch_armor", "ch_skin", "ch_glow")):
        ob = B.quad(m, [(i, 0, 0), (i + 0.1, 0, 0), (i + 0.1, 0, 0.1), (i, 0, 0.1)], m, (0, 0, 1, 1))
        objs.append(ob)
    for o in bpy.context.selected_objects:
        o.select_set(False)
    for o in objs:
        o.select_set(True)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", use_selection=True, export_texcoords=True,
                              export_normals=True, export_extras=True, export_yup=True, export_animations=False,
                              export_vertex_color="NONE", export_copyright="CC0-1.0, Survive the City PoC")


def clear():
    for o in list(bpy.context.scene.objects):
        bpy.data.objects.remove(o)


def preview(out, ids, samples=16):
    """Cycles lineup render of the cast (rest of the scene is a dark floor + three neon lights)."""
    B.reset(); build_materials(TEX)
    xs = []
    for i, cid in enumerate(ids):
        rig, parts, meta = build_character(cid)
        rig.location = ((i - (len(ids) - 1) / 2) * 0.95, 0, 0)
        xs.append(rig.location.x)
        for p in parts[1:]:
            p.hide_render = True
        for tr in rig.animation_data.nla_tracks:
            tr.mute = tr.name != CLIP
    bpy.ops.mesh.primitive_plane_add(size=40)
    fl = bpy.context.active_object
    fm = bpy.data.materials.new("floor"); fm.use_nodes = True
    fm.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.02, 0.022, 0.03, 1)
    fm.node_tree.nodes["Principled BSDF"].inputs["Roughness"].default_value = 0.15
    fl.data.materials.append(fm)
    B.bake_light("AREA", (0, -4, 3.5), "ffffff", 900, radius=6, rot=(math.radians(50), 0, 0))
    B.bake_light("AREA", (-6, 2, 2.5), "ff2e88", 700, radius=3, rot=(math.radians(70), 0, math.radians(-120)))
    B.bake_light("AREA", (6, 2, 2.5), "00e5ff", 700, radius=3, rot=(math.radians(70), 0, math.radians(120)))
    s = bpy.context.scene
    cam = bpy.data.cameras.new("c"); cam.lens = 35
    co = bpy.data.objects.new("c", cam); s.collection.objects.link(co); s.camera = co
    w = max(xs) - min(xs) + 1.2 if xs else 2
    co.location = (0, -max(3.2, w * 0.95), 1.15)
    co.rotation_euler = (math.radians(88), 0, 0)
    s.render.resolution_x, s.render.resolution_y = (1600, 700) if len(ids) > 2 else (900, 900)
    s.cycles.samples = samples; s.cycles.use_denoising = True
    s.render.image_settings.file_format = "PNG"
    s.render.filepath = out
    s.frame_set(FRAME[0])
    bpy.ops.render.render(write_still=True)


TEX = "build/tex"
CLIP = "idle"
FRAME = [1]


def main():
    global TEX
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default="build/raw")
    ap.add_argument("--tex", default="build/tex")
    ap.add_argument("--only", default="")
    ap.add_argument("--preview", default="", help="render a Cycles lineup PNG to this path instead of exporting")
    ap.add_argument("--samples", type=int, default=16)
    ap.add_argument("--clip", default="idle")
    ap.add_argument("--frame", type=int, default=1)
    a = ap.parse_args(sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else sys.argv[1:])
    global CLIP
    TEX = os.path.abspath(a.tex); CLIP = a.clip; FRAME[0] = a.frame
    ids = [i for i in a.only.split(",") if i] or list(CAST) + list(CITIZENS) + list(COMPANIONS)
    if a.preview:
        preview(os.path.abspath(a.preview), [i for i in ids if i in CAST or i in CITIZENS], a.samples)
        return
    out = os.path.abspath(a.out)
    B.reset(); build_materials(TEX)
    export_material_library(f"{out}/characters/materials.glb")
    clear()
    for cid in ids:
        if cid in CAST or cid in CITIZENS:
            rig, parts, _ = build_character(cid)
        else:
            rig, parts = COMPANIONS[cid]()
        export(f"{out}/characters/{cid}.glb", [rig, *parts])
        clear()


if __name__ == "__main__":
    main()
