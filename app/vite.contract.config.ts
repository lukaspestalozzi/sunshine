import { defineConfig } from 'vite';

/** The pages for the tests alone: the contract of the port and the approved cases. */
export default defineConfig({
  root: 'contract',
  base: './',
  worker: { format: 'es' },
  build: {
    outDir: '../dist-contract/contract',
    emptyOutDir: true,
    target: 'esnext',
    rolldownOptions: { input: ['contract/index.html', 'contract/cases.html'] },
  },
});
