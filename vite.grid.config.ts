import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
// Builds the older grid-mission PoC (grid.html) into dist-grid/.
export default defineConfig({ base: './', plugins: [viteSingleFile()], build: { outDir: 'dist-grid', rollupOptions: { input: 'grid.html' } } });
