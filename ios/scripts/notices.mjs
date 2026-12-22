#!/usr/bin/env node
// The licence notices of the iPhone app (CFG-3, design D1): writes ios/App/Resources/licences.json,
// which `Open-source licences` shows, from ios/licences/manifest.json, which names every work that
// is bundled in the app: vendored sources, fonts and symbols. No Swift package comes from outside,
// so there is nothing that a licence plugin could read.
//
//   node ios/scripts/notices.mjs [--check] [--root <repository>]
//
// --check writes nothing and fails when the file is not what the manifest gives now.
//
// The manifest: { "works": [ {
//     "name", "version", "licence", "address"   shown in the app; the licence is an SPDX id
//     "texts": [ ... ]        the licence texts, files under ios/, in the order shown
//     "vendor": "<folder>"    for vendored sources: the folder under ios/Vendor/ that they are in
//     "files": { "<file under ios/>": "<SHA-256>", ... }
//                             for other bundled files (fonts, symbols): what was downloaded
// } ] }
// licences.json: { "works": [ { "name", "version", "licence", "address", "text" } ] }.
//
// Both ways fail when a text is missing or empty; when a file differs from its SHA-256; when
// ios/Vendor/ holds a folder, ios/licences/ a text or ios/App/Resources/Fonts/ a font that the
// manifest lacks; or when a Package.resolved names a package.
//
// Exit codes: 0 fine, 1 findings, one per line, 2 the command could not run.

import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { parseArgs, run } from '../../tools/spec/lib/cli.mjs';

export const MANIFEST = 'licences/manifest.json';
export const OUTPUT = 'App/Resources/licences.json';
const SHOWN = ['name', 'version', 'licence', 'address'];

const names = (dir) => (existsSync(dir) ? readdirSync(dir, { withFileTypes: true }).filter((e) => !e.name.startsWith('.')) : []);

function filesUnder(root, dir, leftOut = []) {
  return names(path.join(root, dir)).flatMap((e) => {
    const file = dir ? `${dir}/${e.name}` : e.name;
    if (leftOut.includes(file)) return [];
    return e.isDirectory() ? filesUnder(root, file, leftOut) : [file];
  });
}

/** The notices of a repository: { text, findings }. `text` is what licences.json must hold. */
export function notices(root) {
  const ios = path.join(root, 'ios');
  const findings = [];
  const find = (file, message) => findings.push(`ios/${file}: ${message}`);
  let manifest;
  try {
    manifest = JSON.parse(readFileSync(path.join(ios, MANIFEST), 'utf8'));
  } catch (e) {
    find(MANIFEST, `cannot be read: ${e.message}`);
    return { text: null, findings };
  }

  const works = [];
  const used = new Set([MANIFEST]);
  for (const work of manifest.works ?? []) {
    const label = work.name ?? '(no name)';
    for (const key of SHOWN) if (typeof work[key] !== 'string' || work[key] === '') find(MANIFEST, `${label}: no ${key}`);
    const texts = (work.texts ?? []).map((file) => {
      used.add(file);
      const full = path.join(ios, file);
      const text = existsSync(full) ? readFileSync(full, 'utf8').replaceAll('\r\n', '\n').trim() : '';
      if (!text) find(file, `the licence text of ${label} is missing`);
      return text;
    });
    if (texts.length === 0) find(MANIFEST, `${label}: no licence text`);
    if (work.vendor && !existsSync(path.join(ios, 'Vendor', work.vendor))) find(`Vendor/${work.vendor}`, `missing: the manifest names it for ${label}`);
    for (const [file, wanted] of Object.entries(work.files ?? {})) {
      used.add(file);
      const full = path.join(ios, file);
      if (!existsSync(full)) find(file, `missing: the manifest names it for ${label}`);
      else {
        const sum = createHash('sha256').update(readFileSync(full)).digest('hex');
        if (sum !== wanted) find(file, `its SHA-256 is ${sum}, the manifest has ${wanted}`);
      }
    }
    works.push({ ...Object.fromEntries(SHOWN.map((k) => [k, work[k]])), text: texts.join('\n\n') });
  }

  const vendors = new Set((manifest.works ?? []).map((w) => w.vendor));
  for (const e of names(path.join(ios, 'Vendor'))) if (!vendors.has(e.name)) find(`Vendor/${e.name}`, 'the manifest names no work for it');
  for (const dir of ['licences', 'App/Resources/Fonts']) for (const file of filesUnder(ios, dir)) if (!used.has(file)) find(file, 'the manifest does not name it');
  for (const file of filesUnder(ios, '', ['.build', 'build', 'reports'])) {
    if (path.posix.basename(file) !== 'Package.resolved') continue;
    const pins = JSON.parse(readFileSync(path.join(ios, file), 'utf8')).pins ?? [];
    for (const pin of pins) find(file, `names the package ${pin.identity ?? pin.package}: no package comes from outside (design D1)`);
  }
  return { text: `${JSON.stringify({ works }, null, 2)}\n`, findings };
}

async function main(argv) {
  const args = parseArgs(argv, { flags: ['check'] });
  const { text, findings } = notices(args.root);
  const output = path.join(args.root, 'ios', OUTPUT);
  if (args.check && text !== null && (!existsSync(output) || readFileSync(output, 'utf8') !== text)) {
    findings.push(`ios/${OUTPUT}: not what the manifest gives: run node ios/scripts/notices.mjs`);
  }
  for (const f of findings) console.log(f);
  if (findings.length) return 1;
  const n = JSON.parse(text).works.length;
  if (!args.check) {
    mkdirSync(path.dirname(output), { recursive: true });
    writeFileSync(output, text);
  }
  console.log(`notices: ${n} work${n === 1 ? '' : 's'} ${args.check ? 'as in' : 'written to'} ios/${OUTPUT}`);
  return 0;
}

run(main, import.meta.url);
