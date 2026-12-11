/**
 * The notices of the third-party code that the website ships (review B20): `third-party-licenses.txt`
 * in the build's root, written by the build (vite.config.ts) from the packages whose modules the
 * page and the workers bundle, each with its own licence file. The fonts and icons arrive as
 * modules too (CSS and SVG imports), so their packages are found the same way.
 *
 * Some packages ship code under a licence besides their own: @jsquash/webp's WASM is libwebp
 * (BSD-3-Clause), whose notice the package does not carry; it is kept in scripts/notices/.
 */
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const NOTICE_FILE = 'third-party-licenses.txt';

/** Notices of code inside a package under another licence than the package's own. */
const EXTRA_NOTICES: Readonly<Record<string, readonly { readonly what: string; readonly file: string }[]>> = {
  '@jsquash/webp': [
    { what: 'libwebp (BSD-3-Clause), compiled to WebAssembly in codec/dec/webp_dec.wasm', file: 'libwebp-COPYING.txt' },
  ],
};

const LICENCE_FILES = ['LICENSE', 'LICENSE.md', 'LICENSE.txt', 'LICENCE', 'COPYING', 'OFL.txt'];

/** The package of a module id inside node_modules (`@scope/name` or `name`), or null. */
export function packageOfModule(id: string): string | null {
  const normalized = id.replace(/\\/g, '/').replace(/^\0/, '');
  const at = normalized.lastIndexOf('/node_modules/');
  if (at < 0) return null;
  const parts = normalized.slice(at + '/node_modules/'.length).split('/');
  const first = parts[0] ?? '';
  if (first === '' || first.startsWith('.')) return null;
  if (first.startsWith('@'))
    return parts[1] === undefined || parts[1] === '' ? null : `${first}/${parts[1].split('?')[0]}`;
  return first.split('?')[0] ?? null;
}

interface PackageJson {
  readonly name: string;
  readonly version: string;
  readonly license?: string;
  readonly homepage?: string;
  readonly repository?: string | { readonly url?: string };
}

/**
 * The text of the notice file for these packages, read from `nodeModules`. Throws when a package
 * has no licence file, so that a build never ships code without its notice.
 */
export function thirdPartyLicenses(packages: Iterable<string>, nodeModules: string): string {
  const names = [...new Set(packages)].sort();
  const sections = names.map((name) => {
    const dir = path.join(nodeModules, ...name.split('/'));
    const pkg = JSON.parse(readFileSync(path.join(dir, 'package.json'), 'utf8')) as PackageJson;
    const licenceFile = LICENCE_FILES.map((f) => path.join(dir, f)).find((f) => existsSync(f));
    if (licenceFile === undefined) throw new Error(`${NOTICE_FILE}: ${name} has no licence file`);
    const source = typeof pkg.repository === 'string' ? pkg.repository : (pkg.repository?.url ?? pkg.homepage);
    const lines = [
      `${pkg.name} ${pkg.version}`,
      `Licence: ${pkg.license ?? 'see below'}`,
      ...(source === undefined ? [] : [`Source: ${source.replace(/^git\+/, '')}`]),
      '',
      readFileSync(licenceFile, 'utf8').trim(),
    ];
    for (const extra of EXTRA_NOTICES[name] ?? []) {
      lines.push('', `${name} contains ${extra.what}:`, '', readNotice(extra.file));
    }
    return lines.join('\n');
  });
  const rule = '='.repeat(78);
  return [
    'Sunshine website: third-party software',
    '',
    'The website contains the following third-party software, each under its own licence, whose',
    'text and notices follow. The website itself is under the Apache License 2.0.',
    '',
    ...sections.flatMap((s) => [rule, '', s, '']),
  ].join('\n');
}

function readNotice(file: string): string {
  return readFileSync(fileURLToPath(new URL(`./notices/${file}`, import.meta.url)), 'utf8').trim();
}
