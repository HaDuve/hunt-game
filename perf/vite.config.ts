import { defineConfig } from 'vite';
// Relative base so the bench can be hosted under any path (EAS Hosting /perf/, a phone on the LAN, the collector server).
// The measured scene comes from ../poc/render (thread 4's renderer): one copy of three.js for both.
export default defineConfig({
  base: './',
  resolve: { dedupe: ['three'] },
  server: { fs: { allow: ['..'] } },
  build: { target: 'es2022', outDir: 'dist', assetsInlineLimit: 0, reportCompressedSize: false, chunkSizeWarningLimit: 2048 },
});
