// Vite: the production build of index.html; in `--mode test` also the case harness page
// (tests/cases/harness.html) for the case runner. Workers are ES module workers.
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig } from 'vite';

const root = import.meta.dirname;

export default defineConfig(({ mode }) => {
  const input: Record<string, string> = {};
  if (existsSync(resolve(root, 'index.html'))) input.main = resolve(root, 'index.html');
  if (mode === 'test') input.harness = resolve(root, 'tests/cases/harness.html');
  return {
    base: './',
    build: {
      target: 'es2022',
      rolldownOptions: { input },
    },
    worker: { format: 'es' },
  };
});
