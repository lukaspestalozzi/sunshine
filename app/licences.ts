import { existsSync, globSync, readFileSync, realpathSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type { Plugin } from 'vite';
import androidLibraries from '../android/libraries.json' with { type: 'json' };

/** The module that `src/licences.d.ts` describes. */
const ID = 'virtual:licences';

/**
 * Gives the page the notices of all libraries in the apps (CFG-3): of the page's own ones with everything that they
 * need, and of the Android app's. The iPhone app has no others. The build stops when it bundles a library that isn't
 * among them, and Gradle does the same for the Android app (`android/app/build.gradle.kts`).
 */
export function licences(): Plugin {
  const libraries = new Map<string, Library>();
  collect(import.meta.dirname, libraries);
  return {
    name: 'licences',
    resolveId: (id) => (id === ID ? `\0${ID}` : undefined),
    load: (id) => (id === `\0${ID}` ? `export default ${JSON.stringify(notices(libraries))}` : undefined),
    generateBundle(_, bundle) {
      for (const chunk of Object.values(bundle)) {
        if (chunk.type !== 'chunk') continue;
        for (const id of chunk.moduleIds) {
          const name = /.*\/node_modules\/((?:@[^/]+\/)?[^/]+)\//.exec(id)?.[1];
          if (name && !libraries.has(name)) this.error(`No notice for ${name}`);
        }
      }
    },
  };
}

/** A file in OkHttp, with a licence of its own. */
const PUBLIC_SUFFIX_LIST =
  'OkHttp contains a list that is made from https://publicsuffix.org/list/public_suffix_list.dat. It is subject to the ' +
  'terms of the Mozilla Public License, version 2.0: https://mozilla.org/MPL/2.0/';

interface Library {
  readonly version: string;
  readonly texts: readonly string[];
}

/** Adds the libraries that a package needs when it runs. */
function collect(folder: string, libraries: Map<string, Library>): void {
  const { dependencies = {} } = JSON.parse(readFileSync(join(folder, 'package.json'), 'utf8'));
  for (const name of Object.keys(dependencies)) {
    // Types are no part of the build.
    if (libraries.has(name) || name.startsWith('@types/')) continue;
    const library = find(name, folder);
    const { version } = JSON.parse(readFileSync(join(library, 'package.json'), 'utf8'));
    libraries.set(name, { version, texts: textsIn(library) });
    collect(library, libraries);
  }
}

function find(name: string, from: string): string {
  const folder = join(from, 'node_modules', name);
  if (existsSync(folder)) return realpathSync(folder);
  if (from === dirname(from)) throw new Error(`${name} is not installed`);
  return find(name, dirname(from));
}

/** The licence of a package and of what it packs. One has it in its README alone. */
function textsIn(library: string): string[] {
  const files = globSync('**/{licen[cs]e,LICEN[CS]E,NOTICE}*', { cwd: library, exclude: ['node_modules'] });
  const texts = files.map((file) => readFileSync(join(library, file), 'utf8'));
  if (texts.length > 0) return texts;
  const [, text] = /^#+ Licen[cs]e.*?$(.*)/ims.exec(readFileSync(join(library, 'README.md'), 'utf8')) ?? [];
  if (!text) throw new Error(`${library} has no licence`);
  return [text];
}

/** Each text once, with the libraries that it belongs to. */
function notices(libraries: ReadonlyMap<string, Library>) {
  const notices = new Map<string, { libraries: string[]; paragraphs: string[] }>();
  const add = (library: string, text: string) => {
    const paragraphs = text.split(/\n\s*\n/).map((paragraph) => paragraph.replace(/\s+/g, ' ').trim()).filter(Boolean);
    const key = paragraphs.join('\n');
    const notice = notices.get(key) ?? { libraries: [], paragraphs };
    notice.libraries.push(library);
    notices.set(key, notice);
  };
  for (const [name, { version, texts }] of libraries) for (const text of texts) add(`${name} ${version}`, text);
  const apache = readFileSync(join(import.meta.dirname, '../LICENSE'), 'utf8');
  for (const name of new Set(Object.values(androidLibraries))) add(name, apache);
  add('Public Suffix List', PUBLIC_SUFFIX_LIST);
  const nameOf = ({ libraries: [first = ''] }: { libraries: string[] }) => first.replace('@', '');
  return [...notices.values()].sort((a, b) => nameOf(a).localeCompare(nameOf(b), 'en'));
}
