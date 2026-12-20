// Raw Blender character GLBs -> shipping GLBs.
//
//   node pipeline/optimize-characters.mjs [build/raw/characters] [dist/characters]
//
// materials.glb  the five shared character materials with their textures (KTX2: ETC1S colour at 256,
//                ORM and UASTC+zstd normals at 128). Loaded once.
// <id>.glb       one character or companion: skinned LOD0..2, clips, COLOR_0. Textures are stripped
//                (the factors stay), so twenty-eight characters don't download the same maps 28 times;
//                the viewer/game swaps each material for the library one with the same name.
// Geometry: EXT_meshopt_compression + KHR_mesh_quantization, like the street block.
import fs from 'node:fs/promises';
import path from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, weld, meshopt, resample, textureCompress } from '@gltf-transform/functions';

import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import { ktx2 } from 'ktx2-encoder/gltf-transform';
import sharp from 'sharp';

const RAW = process.argv[2] ?? 'build/raw/characters';
const OUT = process.argv[3] ?? 'dist/characters';
// small on purpose: these are tiling detail maps (0.12-0.5 m per repeat), the hue is vertex colour
const MAX = 256;

const imageDecoder = async (buf) => {
  const { data, info } = await sharp(buf).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data: new Uint8Array(data), width: info.width, height: info.height };
};

await MeshoptEncoder.ready;
await MeshoptDecoder.ready;
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });

// Crowd LOD2 is a single ch_cloth draw seen from 20 m+: its tiling UVs buy nothing, drop them (8 B/vertex).
const dropFarUVs = () => (doc) => {
  for (const node of doc.getRoot().listNodes()) {
    if (!/_LOD2$/.test(node.getName())) continue;
    for (const p of node.getMesh()?.listPrimitives() ?? []) {
      if (p.getMaterial()?.getName() === 'ch_cloth' && node.getMesh().listPrimitives().length === 1) p.setAttribute('TEXCOORD_0', null);
    }
  }
};

const stripTextures = () => (doc) => {
  for (const m of doc.getRoot().listMaterials()) {
    m.setBaseColorTexture(null).setMetallicRoughnessTexture(null).setNormalTexture(null)
      .setOcclusionTexture(null).setEmissiveTexture(null);
  }
};

async function run(file) {
  const src = path.join(RAW, file), dst = path.join(OUT, file);
  const doc = await io.read(src);
  const lib = file === 'materials.glb';
  const steps = lib
    ? [dedup(), prune(),
      textureCompress({ encoder: sharp, targetFormat: 'png', resize: [MAX, MAX] }),
      textureCompress({ encoder: sharp, targetFormat: 'png', resize: [MAX / 2, MAX / 2], slots: /^(normalTexture|metallicRoughnessTexture|occlusionTexture)$/ }),
      ktx2({ isUASTC: false, qualityLevel: 160, compressionLevel: 2, generateMipmap: true, isPerceptual: true,
        slots: /^(baseColorTexture|emissiveTexture)$/, imageDecoder }),
      ktx2({ isUASTC: false, qualityLevel: 160, compressionLevel: 2, generateMipmap: true, isPerceptual: false,
        slots: /^(metallicRoughnessTexture|occlusionTexture)$/, imageDecoder }),
      ktx2({ isUASTC: true, needSupercompression: true, uastcLDRQualityLevel: 1, enableRDO: true, rdoQualityLevel: 3,
        isNormalMap: true, isPerceptual: false, generateMipmap: true, slots: /^normalTexture$/, imageDecoder })]
    : [stripTextures(), dropFarUVs(), dedup(), prune({ keepAttributes: true }), weld(), resample(),
      // 8-bit normals: skinned figures at street distance, no visible banding
      meshopt({ encoder: MeshoptEncoder, level: 'medium', quantizeNormal: 8 })];
  await doc.transform(...steps);
  await io.write(dst, doc);
  const [a, b] = [(await fs.stat(src)).size, (await fs.stat(dst)).size];
  console.log(`${file.padEnd(18)} ${(a / 1e6).toFixed(2).padStart(6)} MB -> ${(b / 1e3).toFixed(0).padStart(5)} KB`);
}

await fs.rm(OUT, { recursive: true, force: true });
await fs.mkdir(OUT, { recursive: true });
for (const f of (await fs.readdir(RAW)).filter((f) => f.endsWith('.glb')).sort()) await run(f);
