"""Rocketbox FBX -> npz: rest vertices, uvs, normals, materials and weights of the finest mesh, and every bone's rest matrix.
Bodies and hands lose about half their triangles, faces hardly any. Run with a Python that has bpy (Blender as a module) and numpy:
  python extract.py <out dir> <file.fbx> ..."""
import json, os, sys
from concurrent.futures import ProcessPoolExecutor

import bpy
import numpy as np


def thin(o, share=float(os.environ.get('FOLK_SHARE', 0.6))):
    """Fewer triangles where nobody looks: everything but the face, by collapsing the edges that matter least."""
    bpy.context.view_layer.objects.active = o
    face = [g.index for g in o.vertex_groups if not any(k in g.name for k in (' L ', ' R ', 'Pelvis', 'Spine'))]
    keep = o.vertex_groups.new(name='thin')
    for v in o.data.vertices:
        w = sum(e.weight for e in v.groups if e.group in face)
        keep.add([v.index], 1 - 0.85 * min(1, w), 'REPLACE')
    m = o.modifiers.new('thin', 'DECIMATE')
    m.ratio, m.vertex_group, m.vertex_group_factor, m.use_symmetry = share, 'thin', 4, False
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(o.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg)
    o.modifiers.clear(); o.data = me


def one(job):
    out_dir, f = job
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.fbx(filepath=f, use_anim=False)
    arm = [o for o in bpy.data.objects if o.type == 'ARMATURE'][0]
    bones = [b.name for b in arm.data.bones]
    # Files that carry several levels of detail: the finest one.
    o = max((o for o in bpy.data.objects if o.type == 'MESH'), key=lambda m: len(m.data.vertices))
    thin(o)
    me = o.data
    me.calc_loop_triangles()
    nv, nl, nt = len(me.vertices), len(me.loops), len(me.loop_triangles)
    co, uv, nor = np.empty(nv * 3), np.empty(nl * 2), np.empty(nl * 3)
    lv, lt, mt = np.empty(nl, np.int32), np.empty(nt * 3, np.int32), np.empty(nt, np.int32)
    me.vertices.foreach_get('co', co)
    me.uv_layers[0].data.foreach_get('uv', uv)
    me.corner_normals.foreach_get('vector', nor)
    me.loops.foreach_get('vertex_index', lv)
    me.loop_triangles.foreach_get('loops', lt)
    me.loop_triangles.foreach_get('material_index', mt)
    M = np.array(o.matrix_world)
    W = np.zeros((nv, len(bones)), np.float32)
    g = [bones.index(v.name) if v.name in bones else -1 for v in o.vertex_groups]
    for v in me.vertices:
        for e in v.groups:
            if g[e.group] >= 0:
                W[v.index, g[e.group]] += e.weight
    n = os.path.basename(f)[:-4]
    np.savez_compressed(os.path.join(out_dir, n + '.npz'), co=co.reshape(-1, 3) @ M[:3, :3].T + M[:3, 3], uv=uv.reshape(-1, 2), nor=nor.reshape(-1, 3) @ np.linalg.inv(M[:3, :3]),
                        lv=lv, lt=lt.reshape(-1, 3), mt=mt, W=W, joint=np.array([list(arm.matrix_world @ b.head_local) for b in arm.data.bones]),
                        meta=json.dumps(dict(bones=bones, mats=[m.name if m else '' for m in me.materials])))
    return f'{n}: {nv} vertices, {nt} triangles, {[m.name for m in me.materials]}'


if __name__ == '__main__':
    os.makedirs(sys.argv[1], exist_ok=True)
    with ProcessPoolExecutor(4) as ex:
        for line in ex.map(one, [(sys.argv[1], f) for f in sys.argv[2:]]):
            print(line)
