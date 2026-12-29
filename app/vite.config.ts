import { defineConfig } from 'vite';
import { licences } from './licences.ts';

export default defineConfig({
  // The same files stand under /sunshine/ and inside both phone apps.
  base: './',
  plugins: [licences()],
  worker: { format: 'es', plugins: () => [licences()] },
});
