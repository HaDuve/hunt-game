// Copies the shipping neon noir slice (poc/assets/dist: street block, lightmap, probe, character GLBs) and the
// Basis transcoder into public/slice so the `slice` and `cast-crowd` scenes load the real assets. Runs before build.
import fs from 'node:fs';
import path from 'node:path';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const src = path.resolve(root, '../poc/assets/dist');
const out = path.join(root, 'public/slice');
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(path.join(out, 'characters'), { recursive: true });
for (const f of ['street_block.glb', 'street_block_lm.ktx2', 'probe.hdr']) fs.copyFileSync(path.join(src, f), path.join(out, f));
for (const f of fs.readdirSync(path.join(src, 'characters'))) fs.copyFileSync(path.join(src, 'characters', f), path.join(out, 'characters', f));
fs.mkdirSync(path.join(out, 'basis'), { recursive: true });
for (const f of ['basis_transcoder.js', 'basis_transcoder.wasm'])
  fs.copyFileSync(path.join(root, 'node_modules/three/examples/jsm/libs/basis', f), path.join(out, 'basis', f));
console.log('slice ->', path.relative(root, out));
