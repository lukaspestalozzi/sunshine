#!/usr/bin/env node
// Writes the list of manual checks of `docs/manual-checks.md` from the specs (TEST-8), so that the
// list is kept current mechanically. Trust-critical (PROJ-3).
//
// Without --write it prints the list. With --write it replaces the part of the document between
// its two marker lines (tools/lib/manual-list.mjs) and leaves the text around them as it is. The
// check tools/manual-checks-check.mjs fails while the document differs from what this writes.
//
// Usage: node tools/write-manual-checks.mjs [--root <repository root>] [--write]
// Exit status: 0 done, 2 could not run (no document, or its markers missing).

import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { DOC, renderList, splitDocument } from './lib/manual-list.mjs';
import { readCapabilities } from './lib/specs.mjs';

function main(argv) {
  const args = [...argv];
  let root = '.';
  const r = args.indexOf('--root');
  if (r >= 0) [, root] = args.splice(r, 2);
  const write = args[0] === '--write';
  if (root === undefined || args.length > (write ? 1 : 0)) {
    console.error('usage: node tools/write-manual-checks.mjs [--root <repository root>] [--write]');
    return 2;
  }
  try {
    const list = renderList(readCapabilities(root));
    if (!write) {
      console.log(list.join('\n'));
      return 0;
    }
    const path = join(root, DOC);
    const { before, after } = splitDocument(readFileSync(path, 'utf8'));
    writeFileSync(path, [...before, ...list, ...after].join('\n'));
    console.log(`write-manual-checks: wrote the list of ${DOC}`);
    return 0;
  } catch (e) {
    console.error(`write-manual-checks: ${e.message}`);
    return 2;
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) process.exitCode = main(process.argv.slice(2));
