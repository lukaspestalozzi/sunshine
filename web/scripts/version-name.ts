/**
 * The website's version name (ABOUT-2, WEB-2; architecture §11 D62), set by each build: the version
 * of `web/package.json` and the commit the build was made from, as semantic versioning's build
 * metadata, e.g. `0.2.0+83d240b`. The About line then tells builds apart. Outside a git checkout
 * (a source archive), the version alone.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/** What a version name looks like: `<major>.<minor>.<patch>`, then `+` and the short commit. */
export const VERSION_NAME_FORMAT = /^\d+\.\d+\.\d+(?:\+[0-9a-f]{7,40})?$/;

/** The version name of the website in the folder `webDir` (a `file:` URL ending in `/`). */
export function versionName(webDir: URL): string {
  const pkg = JSON.parse(readFileSync(new URL('package.json', webDir), 'utf8')) as { version: string };
  const commit = headCommit(webDir);
  return commit === undefined ? pkg.version : `${pkg.version}+${commit}`;
}

/** The checkout's commit, abbreviated to at least 7 hex digits, or undefined outside a checkout. */
export function headCommit(dir: URL): string | undefined {
  try {
    const out = execFileSync('git', ['rev-parse', '--short=7', 'HEAD'], {
      cwd: fileURLToPath(dir),
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    const commit = out.trim();
    return /^[0-9a-f]{7,40}$/.test(commit) ? commit : undefined;
  } catch {
    return undefined;
  }
}
