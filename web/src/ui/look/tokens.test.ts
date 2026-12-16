import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { COLOURS, cssVar, PALETTE, RGB, withAlpha } from './tokens.ts';

test('the colours are those of LOOK-1', () => {
  assert.deepEqual(COLOURS, {
    paper: '#FFFFFF',
    ink: '#14202B',
    slate: '#4A5866',
    sun: '#FFC400',
    shade: '#3A6496',
    night: '#0E1B2C',
    fog: '#E1E6EB',
    hatch: '#66717D',
    here: '#D42A20',
    stale: '#8A949E',
  });
  assert.equal(PALETTE, COLOURS);
  assert.ok(Object.isFrozen(COLOURS));
});

test('the custom properties of tokens.css hold the same colours, each once', () => {
  const css = readFileSync(new URL('./tokens.css', import.meta.url), 'utf8');
  const properties = [...css.matchAll(/--c-([a-z]+):\s*(#[0-9a-fA-F]{6})\s*;/g)].map(
    ([, name, value]) => [name, (value as string).toUpperCase()] as const,
  );
  assert.deepEqual(Object.fromEntries(properties), COLOURS);
  assert.equal(properties.length, Object.keys(COLOURS).length);
  // One set of values: no other appearance, for dark mode or else (LOOK-1).
  assert.doesNotMatch(css, /prefers-color-scheme/);
});

test('the colours as numbers', () => {
  assert.deepEqual(RGB.paper, [255, 255, 255]);
  assert.deepEqual(RGB.ink, [0x14, 0x20, 0x2b]);
  assert.deepEqual(RGB.shade, [0x3a, 0x64, 0x96]);
  assert.deepEqual(RGB.stale, [0x8a, 0x94, 0x9e]);
  for (const [name, hex] of Object.entries(PALETTE)) {
    const [r, g, b] = RGB[name as keyof typeof RGB];
    assert.equal(`#${[r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')}`.toUpperCase(), hex);
  }
  assert.equal(withAlpha('ink', 0.25), 'rgb(20 32 43 / 0.25)');
  assert.equal(withAlpha('paper', 2), 'rgb(255 255 255 / 1)');
  assert.equal(cssVar('fog'), 'var(--c-fog)');
});

// --- no colour literal anywhere else -------------------------------------------------------------

const LOOK = path.dirname(fileURLToPath(import.meta.url));
const WEB = path.resolve(LOOK, '..', '..', '..');
const SRC = path.join(WEB, 'src');

/** The sources that the published files are made of: src/ without tests and tokens, and the page. */
function sources(): [file: string, text: string][] {
  const out: [string, string][] = [];
  const walk = (dir: string): void => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (entry.name !== 'generated') walk(full);
      } else if (/\.(ts|tsx|css)$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name)) {
        if (full === path.join(LOOK, 'tokens.ts') || full === path.join(LOOK, 'tokens.css')) continue;
        out.push([path.relative(WEB, full), readFileSync(full, 'utf8')]);
      }
    }
  };
  walk(SRC);
  out.push(['index.html', readFileSync(path.join(WEB, 'index.html'), 'utf8')]);
  return out;
}

/** The text without comments; a line comment starts only after white space or at a line's start. */
function withoutComments(text: string): string {
  return text
    .replace(/\/\*[\s\S]*?\*\//g, (comment) => comment.replace(/[^\n]/g, ' '))
    .replace(/<!--[\s\S]*?-->/g, (comment) => comment.replace(/[^\n]/g, ' '))
    .replace(/(^|\s)\/\/.*$/gm, '$1');
}

const NAMED =
  'white|black|red|green|blue|gray|grey|yellow|orange|navy|silver|maroon|purple|teal|olive|lime|aqua|fuchsia';

/** The colour literals of a source: [line, literal]. */
function colourLiterals(file: string, text: string): [number, string][] {
  const found: [number, string][] = [];
  const patterns = [
    /(?<![&\w])#[0-9a-fA-F]{3,8}\b/g,
    /\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch)\(/g,
    file.endsWith('.css')
      ? new RegExp(`(?<=:[^;{}]*)\\b(?:${NAMED})\\b(?![-(])|\\bcolor\\(`, 'gi')
      : new RegExp(`\\b(?:fill|stroke|color|background)=["'](?:${NAMED})["']`, 'gi'),
  ];
  const lines = withoutComments(text).split('\n');
  lines.forEach((line, i) => {
    for (const pattern of patterns) for (const match of line.matchAll(pattern)) found.push([i + 1, match[0]]);
  });
  return found;
}

test('the finder of colour literals finds them, and nothing else', () => {
  assert.deepEqual(colourLiterals('a.ts', "const a = '#fff'; const b = 'rgb(1, 2, 3)';"), [
    [1, '#fff'],
    [1, 'rgb('],
  ]);
  assert.deepEqual(colourLiterals('a.css', 'a { color: white; border: 1px solid black; }'), [
    [1, 'white'],
    [1, 'black'],
  ]);
  assert.deepEqual(colourLiterals('a.tsx', '<path fill="white" />'), [[1, 'fill="white"']]);
  assert.deepEqual(colourLiterals('a.css', '/* #FFFFFF */ a { color: var(--c-ink); fill: currentcolor; }'), []);
  assert.deepEqual(colourLiterals('a.ts', "// Paper #FFFFFF\nconst id = '#map'; const e = '&#123;';"), []);
  assert.deepEqual(colourLiterals('a.css', 'a { color-scheme: light; }'), []);
});

test('no source but tokens.ts and tokens.css writes a colour (LOOK-1)', () => {
  const findings: string[] = [];
  for (const [file, text] of sources()) {
    for (const [line, literal] of colourLiterals(file, text)) findings.push(`${file}:${line}: ${literal}`);
  }
  assert.deepEqual(findings, []);
});
