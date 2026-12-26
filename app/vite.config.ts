import { defineConfig } from 'vite';

export default defineConfig({
  // The same files stand under /sunshine/next/ and inside both phone apps.
  base: './',
  worker: { format: 'es' },
});
