/**
 * The website's builds (architecture section 9):
 *
 * - `vite build`: the production build in `dist/`: static files for any static host (WEB-2), also
 *   in a sub-folder, whose host must then serve `robots.txt` at its root (docs/web-guide.md); every
 *   font, icon, script and style a file of the site itself (WEB-6).
 * - `vite build --mode e2e`: the e2e build in `dist-e2e/`: the same app with `#ports` resolved to
 *   the simulated world (`test/world/install.ts`). Only this alias differs, so the production build
 *   cannot contain the simulation; `scripts/check-build.ts` proves it on the built files.
 */
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import { versionName } from './scripts/version-name';

const version = versionName(new URL('./', import.meta.url));
const fromHere = (path: string) => fileURLToPath(new URL(path, import.meta.url));

export default defineConfig(({ mode }) => {
  const e2e = mode === 'e2e';
  const port = (name: string, fallback: number) => Number(process.env[name] ?? fallback);
  return {
    base: './',
    define: { __SUNSHINE_VERSION__: JSON.stringify(version) },
    resolve: {
      alias: { '#ports': fromHere(e2e ? './test/world/install.ts' : './src/ports/browser/index.ts') },
    },
    oxc: { jsx: { runtime: 'automatic', importSource: 'preact' } },
    build: {
      target: 'es2023',
      outDir: e2e ? 'dist-e2e' : 'dist',
      emptyOutDir: true,
      sourcemap: e2e,
      // WEB-6: fonts, icons and the decoder's wasm as files of the site, never inlined or fetched elsewhere.
      assetsInlineLimit: 0,
    },
    worker: { format: 'es' },
    server: { port: port('SUNSHINE_DEV_PORT', 5173), strictPort: true },
    preview: { port: port('SUNSHINE_PREVIEW_PORT', 4173), strictPort: true },
  };
});
