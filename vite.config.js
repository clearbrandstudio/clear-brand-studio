import { defineConfig } from 'vite';

// base './' → built assets resolve relatively, so the same dist/ works
// locally AND on a GitHub Pages project subpath (/<repo>/).
export default defineConfig({
  base: './',
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 800, // three.js bulk is expected; gzip ≈ 190 kB
  },
});