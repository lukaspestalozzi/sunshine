import { defineConfig } from 'vite';

/** The contract page of the port, for the tests alone. */
export default defineConfig({
  root: 'contract',
  base: './',
  worker: { format: 'es' },
  build: { outDir: '../dist-contract/contract', emptyOutDir: true, target: 'esnext' },
});
