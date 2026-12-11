/**
 * Review of pull request #39 (architecture §11 D9, D78): Vite's dev server (`npx vite`,
 * docs/web-guide.md) injects each imported style sheet as an inline `<style>` element, which the
 * page's `style-src 'self'` blocks, so the app ran unstyled from the source. The dev server's page
 * allows inline styles; every other directive, and the builds' policy, stay as written.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createServer, resolveConfig } from 'vite';
import { describe, expect, it } from 'vitest';

const WEB = new URL('../../../', import.meta.url);
const CONFIG = fileURLToPath(new URL('vite.config.ts', WEB));

const directivesOf = (html: string): string[] =>
  (/http-equiv="Content-Security-Policy"\s+content="([^"]*)"/.exec(html)?.[1] ?? '').split(';').map((d) => d.trim());

describe('the Content-Security-Policy of the dev server (D78)', () => {
  it('allows the inline styles the dev server injects, and changes nothing else', async () => {
    const source = readFileSync(new URL('index.html', WEB), 'utf8');
    const server = await createServer({
      configFile: CONFIG,
      root: fileURLToPath(WEB),
      logLevel: 'silent',
      server: { middlewareMode: true, ws: false },
      optimizeDeps: { noDiscovery: true, include: [] },
    });
    try {
      const served = directivesOf(await server.transformIndexHtml('/', source));
      const written = directivesOf(source);
      expect(served).toContain("style-src 'self' 'unsafe-inline'");
      expect(served.filter((d) => !d.startsWith('style-src'))).toEqual(
        written.filter((d) => !d.startsWith('style-src')),
      );
    } finally {
      await server.close();
    }
  });

  it('is not part of the builds', async () => {
    for (const mode of ['production', 'e2e']) {
      const config = await resolveConfig(
        { configFile: CONFIG, root: fileURLToPath(WEB), logLevel: 'silent', mode },
        'build',
      );
      expect(config.plugins.map((p) => p.name)).not.toContain('sunshine-dev-inline-styles');
    }
  });
});
