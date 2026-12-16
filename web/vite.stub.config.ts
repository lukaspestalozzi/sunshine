// The build of the stub page of the self-test (D6.2): tests/stub into tests/stub/dist. The stub
// gets the web test ids of openspec/STEPS.md 10.2 at build time.
import { defineConfig } from 'vite';
import { webTestIds } from './tests/stub/test-ids.ts';
import { TARGET } from './vite.config.ts';

export default defineConfig({
  root: 'tests/stub',
  base: './',
  publicDir: false,
  define: {
    __STUB_TEST_IDS__: JSON.stringify(webTestIds().map((t) => t.id)),
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    target: TARGET,
    sourcemap: true,
    assetsInlineLimit: 0,
  },
});
