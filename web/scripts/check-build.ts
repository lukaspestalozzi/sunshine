/**
 * The check of the built website (architecture section 9), run after each build:
 *
 *   node scripts/check-build.ts dist          the production build
 *   node scripts/check-build.ts dist-e2e e2e  the e2e build
 *
 * - WEB-2: every page carries `<meta name="robots" content="noindex, nofollow">`, and the root
 *   serves `robots.txt` with `User-agent: *` followed by `Disallow: /`.
 * - The Content-Security-Policy of the architecture (D9) is on every page: requests only to the
 *   site itself and the three servers of NET-3.
 * - WEB-6: no page or style sheet loads a script, style, font or icon from another origin.
 * - NET-2: no page suppresses the `Referer` with a referrer policy.
 * - The production build contains nothing of the e2e simulation (its globals, its bindings, its
 *   marker, its folder); the e2e build does contain them, which shows that the check can see them.
 * - `third-party-licenses.txt` holds the licence of every third-party package the website ships
 *   today, with libwebp's BSD notice and the fonts' Open Font License (review B20).
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

/** Strings that only the e2e simulation contains. */
export const E2E_MARKERS = [
  '__sunshineTest',
  '__sunshineWorldAtLaunch',
  '__sunshineTileBody',
  'sunshine-e2e-world',
  'test/world/',
];

const REQUIRED_CSP = [
  "default-src 'self'",
  "connect-src 'self' https://tile.opentopomap.org https://tiles.mapterhorn.com https://photon.komoot.io",
  "script-src 'self' 'wasm-unsafe-eval'",
  "worker-src 'self'",
  "font-src 'self'",
  "img-src 'self' blob: data:",
];

/** Checks the built files (path relative to the build folder → content); returns the problems. */
export function checkBuildFiles(files: ReadonlyMap<string, string>, kind: 'production' | 'e2e'): string[] {
  const problems: string[] = [];
  const pages = [...files.keys()].filter((f) => f.endsWith('.html'));
  if (!files.has('index.html')) problems.push('index.html is missing');

  for (const page of pages) {
    const html = files.get(page) ?? '';
    if (!/<meta\s+name="robots"\s+content="noindex, nofollow"\s*\/?>/.test(html)) {
      problems.push(`${page}: no <meta name="robots" content="noindex, nofollow"> (WEB-2)`);
    }
    const csp = /<meta\s+http-equiv="Content-Security-Policy"\s+content="([^"]*)"/.exec(html)?.[1];
    if (csp === undefined) {
      problems.push(`${page}: no Content-Security-Policy`);
    } else {
      const directives = csp.split(';').map((d) => d.trim());
      for (const required of REQUIRED_CSP) {
        if (!directives.includes(required)) problems.push(`${page}: the CSP lacks "${required}"`);
      }
    }
    if (/<meta\s+name="referrer"/i.test(html) || /referrerpolicy=/i.test(html)) {
      problems.push(`${page}: sets a referrer policy (NET-2)`);
    }
    for (const m of html.matchAll(/<(?:script|link|img|iframe|source)\b[^>]*\b(?:src|href)="([^"]*)"/gi)) {
      if (isExternal(m[1] ?? '')) problems.push(`${page}: loads ${m[1]} from another origin (WEB-6)`);
    }
  }

  for (const [file, text] of files) {
    if (!file.endsWith('.css')) continue;
    for (const m of text.matchAll(/(?:url\(\s*['"]?|@import\s+['"])([^'")\s]+)/g)) {
      if (isExternal(m[1] ?? '')) problems.push(`${file}: loads ${m[1]} from another origin (WEB-6)`);
    }
  }

  const robots = files.get('robots.txt');
  if (robots === undefined) {
    problems.push('robots.txt is missing (WEB-2)');
  } else {
    const lines = robots
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l !== '');
    if (lines[0] !== 'User-agent: *' || lines[1] !== 'Disallow: /') {
      problems.push('robots.txt does not start with "User-agent: *" followed by "Disallow: /" (WEB-2)');
    }
  }

  const found = new Set<string>();
  for (const [file, text] of files) {
    for (const marker of E2E_MARKERS) if (text.includes(marker)) found.add(`${marker} in ${file}`);
  }
  if (kind === 'production') {
    for (const f of found) problems.push(`the production build contains e2e code: ${f}`);
  } else {
    for (const marker of ['__sunshineTest', 'sunshine-e2e-world']) {
      if (![...found].some((f) => f.startsWith(`${marker} in`))) {
        problems.push(`the e2e build lacks ${marker}: the check cannot see the simulation`);
      }
    }
  }
  return problems;
}

/** The packages that the website ships, each named in the notice file with its licence. */
export const SHIPPED_PACKAGES = [
  '@fontsource/atkinson-hyperlegible-mono',
  '@fontsource/atkinson-hyperlegible-next',
  '@jsquash/webp',
  '@material-symbols/svg-400',
  '@preact/signals',
  '@preact/signals-core',
  'preact',
];

/** Texts of the notices that the packages' licences require besides their own names. */
const REQUIRED_NOTICES = [
  'Apache License',
  'Permission is hereby granted, free of charge',
  'SIL OPEN FONT LICENSE Version 1.1',
  'contains libwebp (BSD-3-Clause)',
  'Copyright (c) 2010, Google Inc. All rights reserved.',
];

/** Checks the notice file of the third-party software (review B20); returns the problems. */
export function checkNotices(files: ReadonlyMap<string, string>): string[] {
  const text = files.get('third-party-licenses.txt');
  if (text === undefined) return ['third-party-licenses.txt is missing (the notices of the third-party software)'];
  const problems: string[] = [];
  const lines = text.split(/\r?\n/);
  for (const name of SHIPPED_PACKAGES) {
    if (!lines.some((line) => line.startsWith(`${name} `) && /^\d/.test(line.slice(name.length + 1)))) {
      problems.push(`third-party-licenses.txt does not name ${name} with its version`);
    }
  }
  for (const notice of REQUIRED_NOTICES) {
    if (!text.includes(notice)) problems.push(`third-party-licenses.txt lacks "${notice}"`);
  }
  return problems;
}

function isExternal(url: string): boolean {
  return /^(?:[a-z][a-z0-9+.-]*:)?\/\//i.test(url) && !/^data:/i.test(url);
}

function readTree(dir: string): Map<string, string> {
  const files = new Map<string, string>();
  const walk = (current: string) => {
    for (const name of readdirSync(current)) {
      const full = path.join(current, name);
      if (statSync(full).isDirectory()) walk(full);
      else if (/\.(html|js|mjs|css|txt|json|map|svg)$/.test(name)) {
        files.set(path.relative(dir, full).split(path.sep).join('/'), readFileSync(full, 'utf8'));
      }
    }
  };
  walk(dir);
  return files;
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const dir = process.argv[2] ?? 'dist';
  const kind = process.argv[3] === 'e2e' ? 'e2e' : 'production';
  const files = readTree(dir);
  const problems = [...checkBuildFiles(files, kind), ...checkNotices(files)];
  if (problems.length > 0) {
    console.error(
      `check-build: ${problems.length} problem(s) in ${dir}:\n${problems.map((p) => `  - ${p}`).join('\n')}`,
    );
    process.exit(1);
  }
  console.log(
    `check-build: ${dir} (${kind}) passes: robots, CSP, own resources, no referrer policy, e2e code, notices`,
  );
}
