import { defineConfig } from 'vite';
// Relative base so the bench can be hosted under any path (EAS Hosting /perf/, a phone on the LAN, the collector server).
export default defineConfig({ base: './', build: { target: 'es2022', outDir: 'dist', assetsInlineLimit: 0, reportCompressedSize: false, chunkSizeWarningLimit: 2048 } });
