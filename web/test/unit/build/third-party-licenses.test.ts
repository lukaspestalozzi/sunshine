/**
 * Review B20: the build writes the licences and notices of the third-party software it ships
 * (scripts/third-party-licenses.ts), and the build check requires them (scripts/check-build.ts).
 */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { SHIPPED_PACKAGES, checkNotices } from '../../../scripts/check-build';
import { NOTICE_FILE, packageOfModule, thirdPartyLicenses } from '../../../scripts/third-party-licenses';

const NODE_MODULES = fileURLToPath(new URL('../../../node_modules', import.meta.url));

describe('the notice file of the third-party software', () => {
  it('finds the package of a bundled module, scoped or not, also for CSS and raw imports', () => {
    expect(packageOfModule('/w/web/node_modules/preact/dist/preact.module.js')).toBe('preact');
    expect(packageOfModule('/w/web/node_modules/@jsquash/webp/codec/dec/webp_dec.js')).toBe('@jsquash/webp');
    expect(packageOfModule('/w/web/node_modules/@material-symbols/svg-400/rounded/info.svg?raw')).toBe(
      '@material-symbols/svg-400',
    );
    expect(packageOfModule('\0/w/node_modules/.vite/deps/x.js')).toBeNull();
    expect(packageOfModule('/w/web/src/main.ts')).toBeNull();
    expect(packageOfModule('C:\\w\\node_modules\\@fontsource\\atkinson-hyperlegible-next\\400.css')).toBe(
      '@fontsource/atkinson-hyperlegible-next',
    );
  });

  it('holds every shipped package with its licence, libwebp and the OFL, and passes the build check', () => {
    const text = thirdPartyLicenses([...SHIPPED_PACKAGES].reverse(), NODE_MODULES);
    expect(checkNotices(new Map([[NOTICE_FILE, text]]))).toEqual([]);
    expect(text).toContain('preact 11.2.0\nLicence: MIT');
    expect(text).toContain('@jsquash/webp 1.5.0\nLicence: Apache-2.0');
    expect(text.indexOf('@fontsource/atkinson-hyperlegible-mono 5.3.0')).toBeLessThan(text.indexOf('preact 11.2.0'));
  });

  it('refuses a package without a licence file', () => {
    const modules = mkdtempSync(path.join(tmpdir(), 'notices-'));
    try {
      mkdirSync(path.join(modules, 'bare'));
      writeFileSync(path.join(modules, 'bare', 'package.json'), '{"name":"bare","version":"1.0.0","license":"MIT"}');
      expect(() => thirdPartyLicenses(['bare'], modules)).toThrow('bare has no licence file');
    } finally {
      rmSync(modules, { recursive: true, force: true });
    }
  });

  it('the build check finds a missing or incomplete notice file', () => {
    expect(checkNotices(new Map())).toEqual([
      'third-party-licenses.txt is missing (the notices of the third-party software)',
    ]);
    const text = thirdPartyLicenses(['preact'], NODE_MODULES);
    const problems = checkNotices(new Map([[NOTICE_FILE, text]]));
    expect(problems).toContain('third-party-licenses.txt does not name @jsquash/webp with its version');
    expect(problems).toContain('third-party-licenses.txt lacks "contains libwebp (BSD-3-Clause)"');
  });
});
