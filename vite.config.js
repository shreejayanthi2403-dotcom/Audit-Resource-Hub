import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// base: './' makes the build work on GitHub Pages under any repo name.
export default defineConfig({
  base: './',
  plugins: [react()],
  // Built into /docs so GitHub Pages can publish it straight from the repo (Settings → Pages → /docs).
  build: { outDir: 'docs', emptyOutDir: true, chunkSizeWarningLimit: 2000 }
});
