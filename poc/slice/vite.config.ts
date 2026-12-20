import { defineConfig } from 'vite';
import path from 'node:path';
// The slice imports three sibling packages straight from source: the rules (core/), the neon renderer (poc/render)
// and the perf harness's WebGL accounting (perf/). One copy of three for all of them.
export default defineConfig({
  base: './',
  resolve: { dedupe: ['three'] },
  server: { host: true, fs: { allow: [path.resolve(__dirname, '../..')] } },
  build: { target: 'es2022', assetsInlineLimit: 0, chunkSizeWarningLimit: 1200, reportCompressedSize: false },
  test: { environment: 'node' },
});
