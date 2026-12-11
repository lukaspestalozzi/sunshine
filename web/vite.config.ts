/**
 * The website's builds (architecture section 9):
 *
 * - `vite build`: the production build in `dist/`: static files for any static host (WEB-2), also
 *   in a sub-folder, whose host must then serve `robots.txt` at its root (docs/web-guide.md); every
 *   font, icon, script and style a file of the site itself (WEB-6).
 * - `vite build --mode e2e`: the e2e build in `dist-e2e/`: the same app with `#ports` resolved to
 *   the simulated world (`test/world/install.ts`). Only this alias differs, so the production build
 *   cannot contain the simulation; `scripts/check-build.ts` proves it on the built files.
 * - Both builds write `third-party-licenses.txt`: the licences and notices of every package whose
 *   modules the page or a worker bundles (scripts/third-party-licenses.ts).
 */
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import type { Plugin } from 'vite';
import { NOTICE_FILE, packageOfModule, thirdPartyLicenses } from './scripts/third-party-licenses';
import { versionName } from './scripts/version-name';

const version = versionName(new URL('./', import.meta.url));
const fromHere = (path: string) => fileURLToPath(new URL(path, import.meta.url));

/**
 * The notice file of the shipped packages: the workers' bundles note their packages first (they are
 * built while the page's modules are transformed), the page's bundle adds its own and writes the file.
 */
function thirdPartyNotices(): { page: Plugin; worker: Plugin } {
  const shipped = new Set<string>();
  const note = (ids: Iterable<string>) => {
    for (const id of ids) {
      const name = packageOfModule(id);
      if (name !== null) shipped.add(name);
    }
  };
  return {
    worker: {
      name: 'sunshine-third-party-notices-worker',
      generateBundle() {
        note(this.getModuleIds());
      },
    },
    page: {
      name: 'sunshine-third-party-notices',
      apply: 'build',
      generateBundle() {
        note(this.getModuleIds());
        this.emitFile({
          type: 'asset',
          fileName: NOTICE_FILE,
          source: thirdPartyLicenses(shipped, fromHere('./node_modules')),
        });
      },
    },
  };
}

/**
 * The dev server (`npx vite`, docs/web-guide.md) injects each imported style sheet as an inline
 * `<style>` element, which the page's `style-src 'self'` (architecture D9) blocks: there, and only
 * there, the page allows inline styles (D78). The builds keep the policy of `index.html` as written.
 */
function devServerInlineStyles(): Plugin {
  const strict = "style-src 'self';";
  return {
    name: 'sunshine-dev-inline-styles',
    apply: 'serve',
    transformIndexHtml(html) {
      if (!html.includes(strict)) throw new Error(`index.html: the CSP has no "${strict}" to relax for the dev server`);
      return html.replace(strict, "style-src 'self' 'unsafe-inline';");
    },
  };
}

export default defineConfig(({ mode }) => {
  const e2e = mode === 'e2e';
  const notices = thirdPartyNotices();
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
    plugins: [notices.page, devServerInlineStyles()],
    worker: { format: 'es', plugins: () => [notices.worker] },
    server: { port: port('SUNSHINE_DEV_PORT', 5173), strictPort: true },
    preview: { port: port('SUNSHINE_PREVIEW_PORT', 4173), strictPort: true },
  };
});
