#!/usr/bin/env node
// The open-source licence notices of the website (CFG-3, D1): one entry for every package that the
// published files are built from, with the text of its licence. Trust-critical (QA-8): it decides
// whether the build fails.
//
//   node scripts/notices.mjs [--root <the web folder>] [--out <file>]
//
// It reads the production dependencies of pnpm-lock.yaml, also those that they depend on, finds
// each installed package and its licence files, and writes src/generated/notices.json (which is
// not committed): a list, sorted by name, of
//   { "name": "...", "version": "...", "licence": "<the package's licence field>", "text": "..." }
// where `text` holds the package's licence files one after another.
// A package that is not installed, or that has no licence file, fails the build.
// Exit codes: 0 written; 1 a package without its licence; 2 the command could not run.

import { existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/** LICENSE, LICENCE, COPYING or NOTICE, alone or with an ending such as `.md`, `.codec.md` or `-MIT`; no code. */
const LICENCE_FILE = /^(licen[sc]e|copying|notice)([.-].*)?$/i;
const CODE_FILE = /\.([cm]?[jt]sx?|json|map)$/i;

/**
 * Reads what this script needs of a pnpm lockfile (version 9): maps nested by indentation, with
 * plain or quoted keys and scalar values. Returns the nested maps; a value is a string or a map.
 */
export function parseLock(text) {
  const root = {};
  const stack = [{ indent: -1, map: root }];
  for (const raw of text.split('\n')) {
    if (raw.trim() === '' || raw.trimStart().startsWith('#')) continue;
    const indent = raw.length - raw.trimStart().length;
    const line = raw.trim();
    let key;
    let rest;
    if (line.startsWith("'") || line.startsWith('"')) {
      const quote = line[0];
      const end = line.indexOf(quote, 1);
      if (end < 0 || line[end + 1] !== ':') continue;
      key = line.slice(1, end);
      rest = line.slice(end + 2).trim();
    } else {
      const colon = line.search(/:(\s|$)/);
      if (colon < 0) continue;
      key = line.slice(0, colon);
      rest = line.slice(colon + 1).trim();
    }
    while (stack[stack.length - 1].indent >= indent) stack.pop();
    const parent = stack[stack.length - 1].map;
    if (rest === '') {
      const map = {};
      parent[key] = map;
      stack.push({ indent, map });
    } else if (rest === '{}') {
      parent[key] = {};
    } else {
      parent[key] = rest.replace(/^(['"])(.*)\1$/, '$2');
    }
  }
  return root;
}

/** The production packages of a lockfile, with those they depend on: [{ name, version, key }]. */
export function productionPackages(lock) {
  const importer = lock.importers?.['.'];
  if (!importer) throw new Error('the lockfile has no importer "."');
  const snapshots = lock.snapshots ?? {};
  const found = new Map();
  const visit = (name, versionWithPeers) => {
    const key = `${name}@${versionWithPeers}`;
    if (found.has(key)) return;
    const snapshot = snapshots[key];
    if (snapshot === undefined) throw new Error(`the lockfile has no snapshot of ${key}`);
    found.set(key, { name, version: versionWithPeers.replace(/\(.*$/, ''), key });
    for (const group of ['dependencies', 'optionalDependencies']) {
      for (const [dep, version] of Object.entries(snapshot[group] ?? {})) visit(dep, String(version));
    }
  };
  for (const [name, entry] of Object.entries(importer.dependencies ?? {})) visit(name, String(entry.version));
  const unique = new Map();
  for (const p of found.values()) unique.set(`${p.name}@${p.version}`, p);
  return [...unique.values()].sort((a, b) =>
    a.name < b.name ? -1 : a.name > b.name ? 1 : a.version < b.version ? -1 : 1,
  );
}

/** The folder of an installed package in pnpm's store of the web folder, or null. */
export function packageFolder(root, pkg) {
  const store = path.join(root, 'node_modules', '.pnpm');
  // pnpm names a store folder after the snapshot: `/` becomes `+`, the peers in brackets `_peer@version`.
  const folder = pkg.key.replaceAll('/', '+').replaceAll('(', '_').replaceAll(')', '');
  const direct = path.join(store, folder, 'node_modules', pkg.name);
  if (existsSync(path.join(direct, 'package.json'))) return direct;
  const linked = path.join(root, 'node_modules', pkg.name);
  if (existsSync(path.join(linked, 'package.json'))) {
    const manifest = JSON.parse(readFileSync(path.join(linked, 'package.json'), 'utf8'));
    if (manifest.version === pkg.version) return realpathSync(linked);
  }
  if (existsSync(store)) {
    const prefix = `${pkg.name.replaceAll('/', '+')}@${pkg.version}`;
    for (const name of readdirSync(store).sort()) {
      if (name !== prefix && !name.startsWith(`${prefix}_`)) continue;
      const candidate = path.join(store, name, 'node_modules', pkg.name);
      if (existsSync(path.join(candidate, 'package.json'))) return candidate;
    }
  }
  return null;
}

/** The licence files of a package: in its folder and in the folders directly below it, sorted. */
export function licenceFiles(folder) {
  const out = [];
  const scan = (dir, depth) => {
    for (const name of readdirSync(dir).sort()) {
      const file = path.join(dir, name);
      const stat = statSync(file);
      if (stat.isDirectory()) {
        if (depth === 0 && name !== 'node_modules') scan(file, 1);
      } else if (LICENCE_FILE.test(name) && !CODE_FILE.test(name)) out.push(file);
    }
  };
  scan(folder, 0);
  return out;
}

/** The notices of the web folder `root`: { notices, problems }. */
export function collectNotices(root) {
  const lockFile = path.join(root, 'pnpm-lock.yaml');
  if (!existsSync(lockFile)) throw new Error(`${lockFile} is missing`);
  const packages = productionPackages(parseLock(readFileSync(lockFile, 'utf8')));
  const notices = [];
  const problems = [];
  for (const pkg of packages) {
    const folder = packageFolder(root, pkg);
    if (folder === null) {
      problems.push(`${pkg.name}@${pkg.version} is not installed: run pnpm install --frozen-lockfile in ${root}`);
      continue;
    }
    const manifest = JSON.parse(readFileSync(path.join(folder, 'package.json'), 'utf8'));
    const files = licenceFiles(folder);
    const text = files
      .map((file) => readFileSync(file, 'utf8').replace(/\r\n/g, '\n').trim())
      .filter((t) => t !== '')
      .join('\n\n');
    if (text === '') {
      problems.push(`${pkg.name}@${pkg.version} has no licence file (CFG-3)`);
      continue;
    }
    const licence = typeof manifest.license === 'string' ? manifest.license : '';
    notices.push({ name: pkg.name, version: pkg.version, licence, text });
  }
  return { notices, problems };
}

function main(argv) {
  let root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  let out = null;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--root' && argv[i + 1]) root = path.resolve(argv[++i]);
    else if (argv[i] === '--out' && argv[i + 1]) out = path.resolve(argv[++i]);
    else {
      console.error(
        `notices: unknown option ${argv[i]}\nusage: node scripts/notices.mjs [--root <the web folder>] [--out <file>]`,
      );
      return 2;
    }
  }
  let result;
  try {
    result = collectNotices(root);
  } catch (error) {
    console.error(`notices: ${error instanceof Error ? error.message : error}`);
    return 2;
  }
  if (result.problems.length > 0) {
    for (const problem of result.problems) console.error(`notices: ${problem}`);
    return 1;
  }
  const file = out ?? path.join(root, 'src', 'generated', 'notices.json');
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, `${JSON.stringify(result.notices, null, 2)}\n`);
  console.log(`notices: ${result.notices.length} packages written to ${path.relative(process.cwd(), file) || file}`);
  return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url))
  process.exitCode = main(process.argv.slice(2));
