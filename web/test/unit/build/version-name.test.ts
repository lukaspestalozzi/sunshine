/**
 * The website's version name (ABOUT-2, WEB-2): set by the build from `web/package.json` and the
 * commit of the checkout, so that the About line tells builds apart; and the page's
 * Content-Security-Policy allows no inline style (architecture §11 D9).
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { VERSION_NAME_FORMAT, headCommit, versionName } from '../../../scripts/version-name';
import { aboutLines } from '../../../src/ui/settings/AboutSection';

const WEB = new URL('../../../', import.meta.url);

describe('the version name (ABOUT-2, WEB-2)', () => {
  it('is the package version and the commit of the checkout, as the build sets it', () => {
    const pkg = JSON.parse(readFileSync(new URL('package.json', WEB), 'utf8')) as { version: string };
    expect(pkg.version).not.toBe('0.0.0');
    const commit = headCommit(WEB);
    const name = versionName(WEB);
    expect(name).toMatch(VERSION_NAME_FORMAT);
    expect(name).toBe(commit === undefined ? pkg.version : `${pkg.version}+${commit}`);
    // The test build is made by the same function (vitest.unit.config.ts), like the website's builds.
    expect(__SUNSHINE_VERSION__).toBe(name);
  });

  it('is shown on the About line', () => {
    expect(aboutLines('0.2.0+83d240b')[0]).toMatchObject({ testId: 'about-version', text: 'Sunshine 0.2.0+83d240b' });
  });

  it('has the form <major>.<minor>.<patch>+<commit>', () => {
    for (const ok of ['0.2.0+83d240b', '1.10.3+0123456789abcdef', '0.2.0']) expect(ok).toMatch(VERSION_NAME_FORMAT);
    for (const bad of ['0.2.0+', '0.2.0+83D240B', '0.2.0 (83d240b)', 'v0.2.0', '0.2+83d240b']) {
      expect(bad).not.toMatch(VERSION_NAME_FORMAT);
    }
  });
});

describe('the Content-Security-Policy of the page (D9)', () => {
  it('allows styles only from the site itself, without inline styles', () => {
    const html = readFileSync(new URL('index.html', WEB), 'utf8');
    const csp = /http-equiv="Content-Security-Policy"\s+content="([^"]*)"/.exec(html)?.[1] ?? '';
    const directives = csp.split(';').map((d) => d.trim());
    expect(directives).toContain("style-src 'self'");
    expect(csp).not.toContain('unsafe-inline');
  });
});
