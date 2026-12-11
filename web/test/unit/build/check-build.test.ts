/** The check of the built files (scripts/check-build.ts) finds what it must. */
import { describe, expect, it } from 'vitest';
import { checkBuildFiles } from '../../../scripts/check-build';

const CSP =
  "default-src 'self'; connect-src 'self' https://tile.opentopomap.org https://tiles.mapterhorn.com https://photon.komoot.io; img-src 'self' blob: data:; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'";

const page = (extra = '') =>
  `<!doctype html><html><head><meta name="robots" content="noindex, nofollow" /><meta http-equiv="Content-Security-Policy" content="${CSP}" />${extra}<script type="module" src="./assets/index.js"></script></head></html>`;

const good = () =>
  new Map([
    ['index.html', page()],
    ['robots.txt', 'User-agent: *\nDisallow: /\n'],
    ['assets/index.js', 'console.log(1)'],
    ['assets/index.css', '@font-face{src:url(./a.woff2)}'],
  ]);

describe('check-build', () => {
  it('passes a good production build', () => {
    expect(checkBuildFiles(good(), 'production')).toEqual([]);
  });

  it('finds e2e code in a production build, and requires it in an e2e build', () => {
    const files = good();
    files.set('assets/index.js', 'window.__sunshineTest = {}; "sunshine-e2e-world"');
    expect(checkBuildFiles(files, 'production')).toEqual([
      'the production build contains e2e code: __sunshineTest in assets/index.js',
      'the production build contains e2e code: sunshine-e2e-world in assets/index.js',
    ]);
    expect(checkBuildFiles(files, 'e2e')).toEqual([]);
    expect(checkBuildFiles(good(), 'e2e')).toHaveLength(2);
  });

  it('requires the robots directive on every page and the robots.txt (WEB-2)', () => {
    const files = good();
    files.set('other.html', page().replace('noindex, nofollow', 'noindex'));
    files.set('robots.txt', 'User-agent: *\nAllow: /\n');
    expect(checkBuildFiles(files, 'production')).toEqual([
      'other.html: no <meta name="robots" content="noindex, nofollow"> (WEB-2)',
      'robots.txt does not start with "User-agent: *" followed by "Disallow: /" (WEB-2)',
    ]);
  });

  it('requires the CSP and finds resources of other origins and referrer policies', () => {
    const files = good();
    files.set(
      'index.html',
      page(
        '<link rel="stylesheet" href="https://fonts.example.com/a.css"><meta name="referrer" content="no-referrer">',
      ).replace("font-src 'self'", 'font-src *'),
    );
    files.set(
      'assets/index.css',
      "@import 'https://cdn.example.com/x.css'; a{background:url(//cdn.example.com/i.svg)}",
    );
    expect(checkBuildFiles(files, 'production')).toEqual([
      'index.html: the CSP lacks "font-src \'self\'"',
      'index.html: sets a referrer policy (NET-2)',
      'index.html: loads https://fonts.example.com/a.css from another origin (WEB-6)',
      'assets/index.css: loads https://cdn.example.com/x.css from another origin (WEB-6)',
      'assets/index.css: loads //cdn.example.com/i.svg from another origin (WEB-6)',
    ]);
  });
});
