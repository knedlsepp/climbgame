import { defineConfig } from 'vite';

// Relative base so the build works on GitHub Pages under /<repo>/.
// SINGLE=1 builds one JS bundle (used to make a standalone HTML file).
const single = !!process.env.SINGLE;

export default defineConfig({
  base: './',
  build: single
    ? { outDir: 'dist-single', rollupOptions: { output: { inlineDynamicImports: true } } }
    : {},
});
