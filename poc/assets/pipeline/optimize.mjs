// Raw Blender GLBs -> shipping GLBs: dedup, prune, weld, resize, KTX2 (Basis), meshopt.
//
//   node pipeline/optimize.mjs [build/raw] [dist]
//
// Texture policy (see README):
//   base colour, emissive  -> ETC1S, sRGB      (smallest download, ~0.5-1 B/px on GPU)
//   ORM, lightmap          -> ETC1S, linear / sRGB
//   normal                 -> UASTC + zstd     (ETC1S smears normals)
// Geometry: EXT_meshopt_compression + KHR_mesh_quantization (three's GLTFLoader + MeshoptDecoder).
import fs from 'node:fs/promises';
import path from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, weld, meshopt, resample, textureCompress } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import { ktx2 } from 'ktx2-encoder/gltf-transform';
import { encodeToKTX2 } from 'ktx2-encoder';
import sharp from 'sharp';

const RAW = process.argv[2] ?? 'build/raw';
const OUT = process.argv[3] ?? 'dist';

const imageDecoder = async (buf) => {
  const { data, info } = await sharp(buf).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data: new Uint8Array(data), width: info.width, height: info.height };
};

await MeshoptEncoder.ready;
await MeshoptDecoder.ready;
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });

/** max texture edge per asset group (texel density vs. the 50 MB GPU budget) */
const MAX = { block: 1024, props: 512, runner: 512 };

async function optimize(src, dst, group) {
  const doc = await io.read(src);
  const max = MAX[group];
  await doc.transform(
    dedup(),
    prune(),
    weld(),
    resample(),
    textureCompress({ encoder: sharp, targetFormat: 'png', resize: [max, max] }),
    // normals and ORM carry fine detail only; half resolution costs little download and GPU memory
    textureCompress({ encoder: sharp, targetFormat: 'png', resize: [max / 2, max / 2], slots: /^(normalTexture|metallicRoughnessTexture|occlusionTexture)$/ }),
    // sign faces by day: the emissive atlas carries the detail at night, the base colour can be half size
    textureCompress({ encoder: sharp, targetFormat: 'png', resize: [max / 2, max / 2], pattern: /^signs_color/ }),
    // colour textures: ETC1S, perceptual (sRGB)
    ktx2({ isUASTC: false, qualityLevel: 160, compressionLevel: 2, generateMipmap: true, isPerceptual: true,
      slots: /^(baseColorTexture|emissiveTexture)$/, imageDecoder }),
    // data textures: ETC1S, linear
    ktx2({ isUASTC: false, qualityLevel: 160, compressionLevel: 2, generateMipmap: true, isPerceptual: false,
      slots: /^(metallicRoughnessTexture|occlusionTexture)$/, imageDecoder }),
    // normals: UASTC + zstd, normal-map tuned
    ktx2({ isUASTC: true, needSupercompression: true, uastcLDRQualityLevel: 1, enableRDO: true, rdoQualityLevel: 3,
      isNormalMap: true, isPerceptual: false, generateMipmap: true, slots: /^normalTexture$/, imageDecoder }),
    meshopt({ encoder: MeshoptEncoder, level: 'medium' }),
  );
  await fs.mkdir(path.dirname(dst), { recursive: true });
  await io.write(dst, doc);
  const [a, b] = [(await fs.stat(src)).size, (await fs.stat(dst)).size];
  console.log(`${path.relative(OUT, dst).padEnd(28)} ${(a / 1e6).toFixed(2).padStart(7)} MB -> ${(b / 1e6).toFixed(3)} MB`);
}

await fs.rm(OUT, { recursive: true, force: true });
await optimize(`${RAW}/street_block.glb`, `${OUT}/street_block.glb`, 'block');
await optimize(`${RAW}/runner.glb`, `${OUT}/runner.glb`, 'runner');
for (const f of (await fs.readdir(`${RAW}/props`)).filter((f) => f.endsWith('.glb')).sort()) {
  await optimize(`${RAW}/props/${f}`, `${OUT}/props/${f}`, 'props');
}

// baked lightmap: ETC1S sRGB with mips (the scale lives in each material's extras.lightmapScale)
const lm = await fs.readFile(`${RAW}/street_block_lm.png`);
const lmKtx = await encodeToKTX2(new Uint8Array(lm), { isUASTC: false, qualityLevel: 200, compressionLevel: 3,
  generateMipmap: true, isPerceptual: true, imageDecoder });
await fs.writeFile(`${OUT}/street_block_lm.ktx2`, lmKtx);
console.log(`street_block_lm.ktx2         ${(lm.length / 1e6).toFixed(2).padStart(7)} MB -> ${(lmKtx.length / 1e6).toFixed(3)} MB`);

// reflection probe: keep RGBE (.hdr) so neon stays brighter than 1.0 in reflections
await fs.copyFile(`${RAW}/probe.hdr`, `${OUT}/probe.hdr`);
