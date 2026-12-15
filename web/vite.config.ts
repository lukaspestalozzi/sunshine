// The build of the website (D1, D2): static files for any path (SITE-1), no plugin.
import { defineConfig } from 'vite';

/** The browsers of SITE-1 at the time of the generation: the latest two major versions. */
export const TARGET = ['chrome152', 'edge152', 'firefox154', 'safari26'];

export default defineConfig({
  base: './',
  publicDir: 'public',
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    target: TARGET,
    sourcemap: true,
    assetsInlineLimit: 0,
  },
  worker: { format: 'es' },
  server: { port: 5173, strictPort: true },
  preview: { port: 4173, strictPort: true },
});
